/* Serves the page (frontend/) on the home network, plays the show on the tree, and
 * keeps the settings.
 *
 *   node server.js [--port 8765] [--data FOLDER] [--no-players] [--film] [--log FILE]
 *
 * --port        where the page is (or TREE_PORT)
 * --data        where the settings are kept (or TREE_DATA; otherwise data/ beside server.js)
 * --no-players  only serves the page and touches no lights, for working on
 *               effects while another computer runs the tree
 * --film        takes new clips of the built-in effects into frontend/clips
 * --log         also writes the log into this file
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { openPlayer } from '../player/index.js';
import { log, logTo } from '../shared/node/log.js';
import { onEdit } from '../shared/node/hot-reload.js';
import { goFirst } from '../shared/node/priority.js';
import { openApi } from './api/api.js';
import { mayConnect } from './api/guard.js';
import { openLink } from './home-assistant/link.js';
import { openReloadableHome } from './trees/reloadable-home.js';
import { pageVersion } from './api/page-version.js';
import { openWebServer } from './api/web-server.js';
import { openStore } from './storage/store.js';

const ROOT = path.join(import.meta.dirname, '..');

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: process.env.TREE_PORT || '8765' },
  data: { type: 'string', default: process.env.TREE_DATA },
  'no-players': { type: 'boolean' },
  film: { type: 'boolean' },
  log: { type: 'string' },
} });
if (options.log) logTo(path.resolve(options.log));

const store = openStore(path.resolve(options.data || path.join(ROOT, 'data')));

goFirst();
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const plays = !options['no-players'];
const inData = store.pathOf('drivers'), ownDrivers = process.env.TREE_DRIVERS || (fs.existsSync(inData) ? inData : null);
const player = openPlayer({ onEvent: event => home.hear(event), drivers: ownDrivers });
const home = openReloadableHome(store, { version, plays, player });
onEdit(() => log('effects reloaded'), log);

const link = openLink({ home, store, version, plays });
const api = openApi({
  home, player, store, version, page: pageVersion(ROOT), plays, link,
  filmFolder: options.film ? path.join(ROOT, 'frontend', 'clips') : null,
});
const requests = openWebServer({ store, home, api, root: ROOT });
requests.server.on('connection', socket => mayConnect(socket) || socket.destroy());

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

function sayWhereItIs({ port }) {
  if (process.env.TREE_HOME_ASSISTANT === 'only') return log('open in Home Assistant');
  log(`open http://localhost:${port}, or on another device the address of this computer`);
  // For whoever sits in front of it. It is no part of the log, which people copy and send.
  const mine = Object.values(os.networkInterfaces()).flat().filter(one => one?.family === 'IPv4' && !one.internal);
  if (process.stdout.isTTY) console.log(mine.map(one => `  http://${one.address}:${port}`).join('\n'));
}

async function begin() {
  // The page first: if its port is taken, another server already runs the tree.
  try {
    await requests.listen({ port: Number(options.port), host: '0.0.0.0' });
  } catch (e) {
    log(e.code === 'EADDRINUSE' ? `port ${options.port} is taken: is another server running?` : e.message);
    process.exit(1);
  }
  sayWhereItIs(requests.server.address());
  if (plays) await home.play();
  else log('pages only, the tree is not played from here');
  await link.start();
}
begin();
