#!/usr/bin/env node
/* Serves the page (web/) on the home network, plays the show on the tree, and
 * keeps the settings.
 *
 *   node server.js [--port 8765] [--data FOLDER] [--no-players] [--film] [--log FILE]
 *
 * --port        where the page is (or TREE_PORT)
 * --data        where the settings are kept (or TREE_DATA; otherwise data/ beside this file)
 * --no-players  only serves the page and touches no lights, for working on
 *               effects while another computer runs the tree
 * --film        takes new clips of the built-in effects into web/clips
 * --log         also writes the log into this file
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { log, logTo } from './common/log.js';
import { goFirst } from './common/priority.js';
import { onEdit } from './player/effects.js';
import { openApi } from './server/api.js';
import { mayConnect } from './server/guard.js';
import { openLink } from './server/home-assistant/link.js';
import { openHome } from './server/home.js';
import { pageVersion } from './server/page-version.js';
import { openRequests } from './server/requests.js';
import { takeOver } from './server/former-version.js';
import { openStore } from './server/store.js';

const HERE = import.meta.dirname, WEB = path.join(HERE, 'web');
/** A long video over a weak Wi-Fi takes its time. */
const LONGEST_REQUEST_MS = 3600e3;

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: process.env.TREE_PORT || '8765' },
  data: { type: 'string', default: process.env.TREE_DATA },
  'no-players': { type: 'boolean' },
  film: { type: 'boolean' },
  log: { type: 'string' },
} });
if (options.log) logTo(path.resolve(options.log));

const store = openStore(path.resolve(options.data || path.join(HERE, 'data')));
// Only into the usual folder: a trial with a folder of its own must not find real lights.
if (!options.data) takeOver(store, HERE);
// Drivers of the owner's own. The players hear of the folder, too (drivers/index.js).
const ownDrivers = store.pathOf('drivers');
if (!process.env.TREE_DRIVERS && fs.existsSync(ownDrivers)) process.env.TREE_DRIVERS = ownDrivers;

goFirst();
const { version } = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'));
const plays = !options['no-players'];
const home = openHome(store, { version, plays });
onEdit(() => log('effects reloaded'), log);

const link = openLink({ home, store, version, plays });
const handlerOf = openApi({
  home, store, version, page: pageVersion(WEB), plays, link,
  filmFolder: options.film ? path.join(WEB, 'clips') : null,
});
const server = http.createServer(openRequests({ store, home, handlerOf, web: WEB }));
server.requestTimeout = LONGEST_REQUEST_MS;
server.on('connection', socket => mayConnect(socket) || socket.destroy());
server.on('error', e => {
  log(e.code === 'EADDRINUSE' ? `port ${options.port} is taken: is another server running?` : e.message);
  process.exit(1);
});
// The page first: if its port is taken, another server already runs the tree.
server.listen(Number(options.port), '0.0.0.0', async () => {
  const mine = Object.values(os.networkInterfaces()).flat().filter(one => one?.family === 'IPv4' && !one.internal);
  const { port } = server.address();
  if (process.env.TREE_HOME_ASSISTANT === 'only') log('open in Home Assistant');
  else {
    log(`open http://localhost:${port}, or on another device the address of this computer`);
    // For whoever sits in front of it. It is no part of the log, which people copy and send.
    if (process.stdout.isTTY) console.log(mine.map(one => `  http://${one.address}:${port}`).join('\n'));
  }
  if (plays) await home.play();
  else log('pages only, the tree is not played from here');
  await link.start();
});

// Everything above answers for its own mistakes. If one slips through all the
// same, a dark tree would be worse than a request that went wrong.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, e => log('error:', e?.stack || e));

let isEnding = false;
async function end() {
  if (isEnding) return;
  isEnding = true;
  await Promise.all([link.close(), home.close()]);
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, end);
