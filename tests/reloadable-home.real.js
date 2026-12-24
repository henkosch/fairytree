/* The home that is opened anew with other files while it plays (server/trees/reloadable-home.js): with
 * the real player, on made-up strings; only their processes are others. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test, { after, before } from 'node:test';
import { flowing, made } from './help/made-up-tree.js';
import { eventually, pause } from './help/wait.js';
import { openReloadableHome } from '../server/trees/reloadable-home.js';
import { openPlayer } from '../player/index.js';
import { openStore } from '../server/storage/store.js';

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
  const player = openPlayer({ onEvent: event => own.hear(event) });
  const own = openReloadableHome(store, { version: '1', plays: true, player });
  // Whoever begins to play on lights says that they answer.
  const said = [];
  t.mock.method(console, 'log', line => said.push(line));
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
    const isReopened = own.reopen(() => store.write('settings', { brightness: 50 }), assert.fail);
    await null;
    assert.equal(own.treeOf('1').state().strings.length, 2, 'nobody hears in between that there are none');
    await isReopened;
    await pause(1500);
    assert.ok([one, two].every(flowing));
    assert.equal(said.filter(line => /answering/.test(line)).length, 2, `each was begun with once: ${said.join('\n')}`);
    assert.deepEqual(own.treeOf('1').state().strings.map(({ playing }) => playing), [true, true]);
    await isSentOn;
    // It asks again, and nothing of the home before is in its way.
    let isOver = false;
    const isSentOnAgain = watching().then(() => {
      isOver = true;
    });
    await pause(1000);
    assert.deepEqual([isOver, own.treeOf('1').state().microphone.trouble], [false, null]);
    own.endWatching();
    await isSentOnAgain;
    own.treeOf('1').setBrightness(60);
    assert.equal(store.read('settings').brightness, 60);
  } finally {
    await own.close();
  }
});
