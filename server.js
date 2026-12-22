#!/usr/bin/env node
/* Serves the page (web/) on the home network, plays the show on the tree, and
 * keeps the settings.
 *
 *   node server.js [--port 8765] [--data FOLDER] [--no-players]
 *
 * --data        where the settings are kept (or TREE_DATA; otherwise data/ beside this file)
 * --no-players  only serves the page and touches no lights, for working on
 *               effects while another computer runs the tree
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { keep } from './player/keeper.js';
import { isEffect, load, onEdit } from './player/effects.js';
import { saveClip } from './server/clips.js';
import { openFavourites } from './server/favourites.js';
import { send, sendFile, jsonBody } from './server/http.js';
import { hide, log, recentLog } from './server/log.js';
import { openScan } from './server/scan.js';
import { openShow } from './server/show.js';
import { openStore, takeOver } from './server/store.js';
import livingRoom from './web/trees/living_room.js';

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: '8765' }, data: { type: 'string', default: process.env.TREE_DATA }, 'no-players': { type: 'boolean' },
} });
const HERE = import.meta.dirname, WEB = path.join(HERE, 'web'), PLAYERS = !options['no-players'];
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version;

const store = openStore(path.resolve(options.data || path.join(HERE, 'data')));
// Only into the usual folder: a trial with a folder of its own must not find real lights.
if (!options.data) takeOver(store, HERE);

await load();
const show = openShow(store, isEffect);
const favourites = openFavourites(store, show, isEffect);

/** Until lights are set up, a simulated string for each one in the layout. */
const simulated = () => (store.read('layout') || livingRoom).strings.map(s => ({ name: '', driver: 'simulated', leds: s.points.length }));
let configs = store.read('strings');
if (!configs.length) configs = simulated();
const keepPrivate = () => hide(configs.flatMap(c => [c.address, c.id]));
keepPrivate();

let tree = null;
const state = () => ({
  version: VERSION, show: show.get(), ...favourites.state(), players: PLAYERS,
  strings: tree ? tree.state() : [],
});

/** LEDs on each string: what the lights say, else what the layout has. */
function ledsNow() {
  const placed = (store.read('layout') || livingRoom).strings.map(s => s.points.length);
  return tree ? tree.state().map((s, i) => s.leds || placed[i] || 100) : placed;
}
const scan = openScan(store, { show, ledsNow, setLayout: layout => tree?.setLayout(layout) });

/** What the page can ask: path, method, answer. Bodies are small JSON. */
const API = {
  'GET state': (req, res) => send(res, 200, state()),
  'GET log': (req, res) => send(res, 200, `version ${VERSION}, Node ${process.version}, ${os.type()} ${os.release()} ${os.arch()}\n\n${recentLog()}`, 'text/plain; charset=utf-8'),
  'POST show': (req, res) => jsonBody(req, res, ({ id, params = {} }) => {
    if (id !== null && !isEffect(id)) return send(res, 400, { error: 'unknown effect' });
    if (!params || typeof params !== 'object' || Array.isArray(params)) return send(res, 400, { error: 'params' });
    if (id !== show.get().id) log(id === null ? 'lights off' : 'show ' + id);
    show.set(id, params);
    favourites.picked();
    send(res, 200, state());
  }),
  'POST favourite': (req, res) => jsonBody(req, res, ({ id, on }) => {
    if (!isEffect(id)) return send(res, 400, { error: 'unknown effect' });
    favourites.set(id, !!on);
    log(on ? 'favourite' : 'not favourite', id);
    send(res, 200, state());
  }),
  'POST rotate': (req, res) => jsonBody(req, res, ({ on }) => {
    favourites.setRotation(!!on);
    log('rotation', on ? 'on' : 'off');
    send(res, 200, state());
  }),
  'POST clip': (req, res, url) => {
    const id = url.searchParams.get('id');
    if (!isEffect(id)) return send(res, 400, { error: 'unknown effect' });
    saveClip(req, res, id);
  },
};

const server = http.createServer((req, res) => {
  let url, file;
  try { url = new URL(req.url, 'http://local'); file = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, { error: 'address' }); }
  if (url.pathname.startsWith('/api/scan/')) return scan.answer(req, res, url.pathname.slice(10), url);
  if (url.pathname.startsWith('/api/')) {
    const answer = API[`${req.method} ${url.pathname.slice(5)}`];
    return answer ? answer(req, res, url) : send(res, 404, { error: 'unknown' });
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  // Only files inside web/, nothing above it.
  file = path.join(WEB, file === '/' ? 'index.html' : file);
  if (!file.startsWith(WEB + path.sep)) return send(res, 404, 'not found', 'text/plain');
  sendFile(req, res, file);
});

onEdit(() => log('effects reloaded'), log);

server.on('error', e => {
  log(e.code === 'EADDRINUSE' ? `port ${options.port} is taken: is another server running?` : e.message);
  process.exit(1);
});
// The page first: if its port is taken, another server already runs the tree.
server.listen(Number(options.port), '0.0.0.0', async () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  log('open', ['localhost', ...ips].map(ip => `http://${ip}:${server.address().port}`).join('  '));
  if (!PLAYERS) return log('pages only, the tree is not played from here');
  tree = await keep(configs, {
    layout: store.read('layout'), show: show.forPlayers(),
    save: changed => { configs = changed; keepPrivate(); store.write('strings', changed); },
  });
  show.onChange(() => tree.setShow(show.forPlayers()));
});

let ending = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, async () => {
  if (ending) return;
  ending = true;
  scan.close();
  show.close();
  await tree?.close();
  process.exit(0);
});
