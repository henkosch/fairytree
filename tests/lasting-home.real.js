/* The home that is opened anew with other files while it plays (server/lasting-home.js): with
 * the real supervisor and its players, on made-up strings, all in this process. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test, { after, before } from 'node:test';
import { flowing, made } from './help/made-up-tree.js';
import { eventually, pause } from './help/wait.js';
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
    /** A page that wants all that comes by itself. Resolves when it is sent on. */
    const watching = () => {
      const page = new PassThrough();
      own.watch({ tree: own.treeOf('1'), what: ['pictures', 'sound'] }).begin(page);
      return new Promise(done => page.resume().on('end', done));
    };
    const isSentOn = watching();
    await own.reopen(() => store.write('settings', { brightness: 50 }), assert.fail);
    assert.ok(players.length === 2 && players.every(Boolean));
    assert.deepEqual(supervisor.players(), players);
    await isSentOn;
    // It asks again, and nothing of the home before is in its way.
    let isOver = false;
    const isSentOnAgain = watching().then(() => {
      isOver = true;
    });
    await pause(1000);
    assert.deepEqual([isOver, own.treeOf('1').state().music_device.trouble], [false, null]);
    own.endWatching();
    await isSentOnAgain;
    own.treeOf('1').setBrightness(60);
    assert.equal(store.read('settings').brightness, 60);
  } finally {
    await own.close();
  }
});
