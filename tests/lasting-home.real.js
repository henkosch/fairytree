/* The home that is opened anew with other files while it plays (server/lasting-home.js): with
 * the real supervisor and its players, on made-up strings, all in this process. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test, { after, before } from 'node:test';
import { flowing, made } from './help/made-up-tree.js';
import { eventually } from './help/wait.js';
import { openLastingHome } from '../server/lasting-home.js';
import { openStore } from '../server/store.js';

const lamps = [made(1), made(2)];
const [one, two] = lamps;
const entry = ({ address, id }) => ({ name: '', driver: 'govee', address, id, leds: 200 });
before(() => Promise.all(lamps.map(lamp => lamp.power())));
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

test('the players of strings that stay are the same ones, and a page that watches is sent on', { timeout: 120000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-lasting-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const store = openStore(folder);
  store.write('strings', [entry(one), entry(two)]);
  const own = openLastingHome(store, { version: '1', plays: true });
  const { letGo } = own;
  let supervisor, players;
  own.letGo = () => {
    const running = letGo();
    supervisor = running.get('1');
    players = supervisor.players();
    return running;
  };
  try {
    await own.play();
    await eventually('both play', () => [one, two].every(flowing));
    const page = new PassThrough();
    own.treeOf('1').watchPictures({}).begin(page);
    const isSentOn = new Promise(done => page.resume().on('end', done));
    await own.reopen(() => store.write('settings', { brightness: 50 }), assert.fail);
    assert.ok(players.length === 2 && players.every(Boolean));
    assert.deepEqual(supervisor.players(), players);
    await isSentOn;
    own.treeOf('1').setBrightness(60);
    assert.equal(store.read('settings').brightness, 60);
  } finally {
    await own.close();
  }
});
