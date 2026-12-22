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
import { find, isEffect, load, onEdit, setOwn } from './player/effects.js';
import { goFirst } from './player/priority.js';
import { saveClip } from './server/clips.js';
import { openFavourites } from './server/favourites.js';
import { HEADERS, refusal } from './server/guard.js';
import { failed, send, sendFile, jsonBody } from './server/http.js';
import { hide, log, recentLog } from './server/log.js';
import { openScan } from './server/scan.js';
import { openShow } from './server/show.js';
import { SHORTEST, cookieFor, isSignedIn, setPassword, signIn, signInPage } from './server/sign-in.js';
import { openStore, takeOver } from './server/store.js';
import { tidy } from './web/app/settings.js';
import { NEW, openRecipes } from './web/app/recipes.js';
import livingRoom from './web/trees/living_room.js';

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: '8765' }, data: { type: 'string', default: process.env.TREE_DATA }, 'no-players': { type: 'boolean' },
} });
const HERE = import.meta.dirname, WEB = path.join(HERE, 'web'), PLAYERS = !options['no-players'];
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version;

const store = openStore(path.resolve(options.data || path.join(HERE, 'data')));
// Only into the usual folder: a trial with a folder of its own must not find real lights.
if (!options.data) takeOver(store, HERE);

goFirst();
await load();
const recipes = openRecipes(store.read('recipes'), () => { setOwn({ recipes: recipes.list() }); store.write('recipes', recipes.list()); });
setOwn({ recipes: recipes.list() });
const isShow = id => !!find(id);
const show = openShow(store, find);
const favourites = openFavourites(store, show, isShow);

/** Until lights are set up, a simulated string for each one in the layout. */
const simulated = () => (store.read('layout') || livingRoom).strings.map(s => ({ name: '', driver: 'simulated', leds: s.points.length }));
let configs = store.read('strings');
if (!configs.length) configs = simulated();
const keepPrivate = () => hide(configs.flatMap(c => [c.address, c.id]));
keepPrivate();

let tree = null;
const state = () => ({
  version: VERSION, show: show.get(), ...favourites.state(), recipes: recipes.list(), players: PLAYERS, password: !!store.read('settings').password,
  strings: tree ? tree.state() : [],
});

const scan = openScan(store, layout => { store.write('layout', layout); tree?.setLayout(layout); });

/** Profiles and recipes: shows of the owner's own, whose clips stay in the data folder. */
const isOwn = id => [...store.read('profiles'), ...recipes.list()].some(x => x.id === id);
const FILE_NAME = /^[\w-]+$/;
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

/** What the page can ask: path, method, answer. Bodies are small JSON. */
const API = {
  'GET state': (req, res) => send(res, 200, state()),
  'GET layout': (req, res) => send(res, 200, JSON.stringify(store.read('layout'))),
  'GET log': (req, res) => send(res, 200, `version ${VERSION}, Node ${process.version}, ${os.type()} ${os.release()} ${os.arch()}\n\n${recentLog()}`, 'text/plain; charset=utf-8'),
  'POST show': (req, res) => jsonBody(req, res, ({ id, params = {} }) => {
    if (id !== null && !isShow(id)) return send(res, 400, { error: 'unknown effect' });
    if (!params || typeof params !== 'object' || Array.isArray(params)) return send(res, 400, { error: 'params' });
    if (id !== show.get().id) log(id === null ? 'lights off' : 'show ' + id);
    // What comes from outside goes into a player only if it is a good recipe.
    if (params.recipe !== undefined) params = tidy(params, find(id).effect.defaults);
    show.set(id, params);
    favourites.picked();
    send(res, 200, state());
  }),
  'POST favourite': (req, res) => jsonBody(req, res, ({ id, on }) => {
    if (!isShow(id)) return send(res, 400, { error: 'unknown effect' });
    favourites.set(id, !!on);
    log(on ? 'favourite' : 'not favourite', id);
    send(res, 200, state());
  }),
  'POST rotate': (req, res) => jsonBody(req, res, ({ on }) => {
    favourites.setRotation(!!on);
    log('rotation', on ? 'on' : 'off');
    send(res, 200, state());
  }),
  'POST recipe': (req, res) => jsonBody(req, res, recipe => {
    const id = recipes.save(recipe), { id: on, params } = show.get();
    if (!id) return send(res, 400, { error: 'not a good recipe' });
    log('recipe', id, 'saved');
    // The tree shows just this already, unsaved: it goes on under its own id.
    const now = find(id).params.recipe, there = on && (params.recipe || find(on)?.params.recipe);
    if (there && JSON.stringify(there.layers) === JSON.stringify(now.layers)) show.rename(id);
    send(res, 200, { ...state(), saved: id });
  }),
  'POST remove': (req, res) => jsonBody(req, res, ({ id }) => {
    // The picture stays, as a recipe that is not saved.
    const plays = show.get().id === id, recipe = show.get().params.recipe || find(id)?.params.recipe;
    if (!recipes.remove(id)) return send(res, 400, { error: 'nothing to remove' });
    log('removed', id);
    if (plays) show.rename(NEW, { recipe });
    favourites.set(id, false);
    send(res, 200, state());
  }),
  'POST password': (req, res) => jsonBody(req, res, async ({ password }) => {
    if (password !== null && !(typeof password === 'string' && password.length >= SHORTEST)) return send(res, 400, { error: `at least ${SHORTEST} characters, or null for none` });
    await setPassword(store, password);
    log(password === null ? 'password removed' : 'password set');
    // Whoever set it stays signed in; everybody else has to sign in again.
    res.setHeader('Set-Cookie', cookieFor(store.read('settings').password));
    send(res, 200, state());
  }),
  'POST sign-out': (req, res) => { res.setHeader('Set-Cookie', cookieFor(null)); send(res, 200, { ok: true }); },
  'POST clip': (req, res, url) => {
    const id = url.searchParams.get('id') || '';
    if (isOwn(id) && FILE_NAME.test(id)) return saveClip(req, res, id, store.folder('clips'));
    if (!isShow(id)) return send(res, 400, { error: 'unknown effect' });
    // The clips that come with the program are filmed by tools/record-clips.js on this computer.
    if (!isLocal(req)) return send(res, 403, { error: 'only from the computer that runs the server' });
    return saveClip(req, res, id, path.join(WEB, 'clips'));
  },
};

async function answer(req, res) {
  for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
  let url;
  try { url = new URL(req.url, 'http://local'); } catch (e) { return send(res, 400, { error: 'address' }); }
  const file = url.pathname, settings = store.read('settings');
  const refused = refusal(req, file, settings.names);
  if (refused) {
    res.setHeader('Connection', 'close');            // whatever else it wanted to send
    return send(res, refused[0], { error: refused[1] });
  }
  if (file === '/sign-in' && req.method === 'POST') return signIn(req, res, settings.password);
  if (!isSignedIn(req, settings.password)) {
    // The files that come with the program are no secret; everything else is.
    const shipped = /\.(js|css|svg|png|jpg|mp4|woff2)$/.test(file) && !file.startsWith('/own-clips/');
    if (!shipped) return /^\/[^/]*$/.test(file) ? signInPage(req, res) : send(res, 401, { error: 'sign in first' });
  }
  if (file === '/sign-in') { res.writeHead(303, { Location: './' }); return res.end(); }

  if (file.startsWith('/api/scan/')) return scan(req, res, file.slice(10), url);
  if (file.startsWith('/api/')) {
    const request = API[`${req.method} ${file.slice(5)}`];
    return request ? request(req, res, url) : send(res, 404, { error: 'unknown' });
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  // Our files have plain names only: nothing here leads out of the folder.
  if (!/^(\/[\w-][\w.-]*)*\/?$/.test(file)) return send(res, 404, 'not found', 'text/plain');
  if (file.startsWith('/own-clips/')) return sendFile(req, res, path.join(store.folder('clips'), file.slice(11)));
  return sendFile(req, res, path.join(WEB, file === '/' ? 'index.html' : file));
}

const server = http.createServer((req, res) => {
  res.on('error', () => {});
  answer(req, res).catch(e => failed(res, e));
});
// A long video over a weak Wi-Fi takes its time.
server.requestTimeout = 3600e3;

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

// Everything above answers for its own mistakes. If one slips through all the
// same, a dark tree would be worse than a request that went wrong.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, e => log('error:', e?.stack || e));

let ending = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, async () => {
  if (ending) return;
  ending = true;
  show.close();
  await tree?.close();
  process.exit(0);
});
