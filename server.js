#!/usr/bin/env node
/* Serves the simulator (web/) on the home network and lets it switch the
 * effect on the real tree.
 *
 *   node server.js [--port 8765] [--no-players]
 *
 * It also runs the tree: one player per string (player/player.js), restarted if
 * one stops, and it watches the strings over the network (player/keeper.js).
 * With --no-players it only serves the pages, for working on effects
 * while another machine runs the tree.
 *
 * Choosing an effect on the page tells the players, the same way
 * `node player/player.js select NAME` does. Effects can be starred as
 * favourites, and in rotation the server picks a random favourite every
 * 2-3 minutes (kept in favourites.json, so it survives a restart).
 */
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { keep } from './player/keeper.js';
import { chosen, choose } from './player/choice.js';
import { names, onEdit } from './player/effects.js';
import { likedState, setFavourite, setRotation, picked } from './server/favourites.js';
import { saveClip } from './server/clips.js';
import { scanRequest } from './server/scan.js';
import { send, sendFile, jsonBody } from './server/http.js';

const WEB = path.join(import.meta.dirname, 'web');
const PLAYERS = !process.argv.includes('--no-players');
const portArg = process.argv.indexOf('--port');
const PORT = portArg > 0 ? parseInt(process.argv[portArg + 1], 10) : 8765;
const log = (...what) => console.log(new Date().toLocaleTimeString(), ...what);

/** What the pages can ask: path, method, answer. Bodies are small JSON. */
const API = {
  'GET state': (req, res) => send(res, 200, { effect: chosen(), ...likedState(), strings: tree ? tree.state() : [] }),
  'POST select': (req, res) => jsonBody(req, ({ effect }) => {
    if (!names().includes(effect)) return send(res, 400, { error: 'unknown effect' });
    try { choose(effect); } catch (e) { log('select failed:', e.message); return send(res, 500, { error: 'could not switch' }); }
    picked();
    log(req.socket.remoteAddress, 'select', effect);
    send(res, 200, { effect });
  }),
  'POST favourite': (req, res) => jsonBody(req, ({ effect, on }) => {
    if (!names().includes(effect)) return send(res, 400, { error: 'unknown effect' });
    setFavourite(effect, on);
    log(req.socket.remoteAddress, on ? 'favourite' : 'not favourite', effect);
    send(res, 200, likedState());
  }),
  'POST rotate': (req, res) => jsonBody(req, ({ on }) => {
    setRotation(!!on);
    log(req.socket.remoteAddress, 'rotation', on ? 'on' : 'off');
    send(res, 200, likedState());
  }),
  'POST clip': (req, res, url) => {
    const id = url.searchParams.get('effect') || '';
    if (!names().includes(id)) return send(res, 400, { error: 'unknown effect' });
    saveClip(req, res, id);
  },
};

const server = http.createServer((req, res) => {
  let url, file;
  try { url = new URL(req.url, 'http://local'); file = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, { error: 'address' }); }
  if (url.pathname.startsWith('/api/scan/')) return scanRequest(req, res, url.pathname.slice(10), url);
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

onEdit(() => log('effects reloaded'));

// The tree first: if it cannot start, another server already runs it.
let tree = null;
keep({ players: PLAYERS }).then(t => {
  tree = t;
  console.log(new Date().toLocaleTimeString(), PLAYERS ? 'playing on the tree' : 'pages only, the tree is not played from here');
}).catch(e => { console.log(new Date().toLocaleTimeString(), 'cannot start:', e.message); process.exit(1); });

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log('simulator on', ips.map(ip => `http://${ip}:${PORT}`).join('  '));
});
