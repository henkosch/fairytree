/* The data folder takes no writes at all: the disk is full, or another program
 * holds the files. The tree plays all the same, from the first moment, and nothing
 * in the folder is another thing afterwards. The whole program, on pretended lights. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test, { after, before } from 'node:test';
import { flowing, forget, made } from './help/made-up-tree.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const lamps = [made(1), made(2)];
const [low, high] = lamps.map(({ address, id }) => ({ name: '', driver: 'govee', address, id, leds: 200 }));
before(() => Promise.all(lamps.map(lamp => lamp.power())));
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

/** The home as it is before each test. */
const HOME = `${DATA}-before`;
const write = (name, value) => {
  fs.mkdirSync(path.dirname(path.join(DATA, name)), { recursive: true });
  fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(value));
};
/** Every file with what is in it. */
const inFolder = () => Object.fromEntries(fs.readdirSync(DATA, { recursive: true, withFileTypes: true })
  .filter(one => one.isFile())
  .map(one => [path.relative(DATA, path.join(one.parentPath, one.name)), fs.readFileSync(path.join(one.parentPath, one.name), 'utf8')]));
const lit = lamp => lamp.frames.at(-1)?.rgb.some(Boolean);

/** The slot of this moment, and it wants another show and another brightness than what is on. */
const NOW = { id: 'all', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: 'snow' }, every_min: 0, brightness: 60 };

/** Where somebody has measured the LEDs, on a tree that is so wide at the bottom. */
function measured(width) {
  const LEDS = 200, at = i => 1 - i / LEDS;
  const point = i => [width * at(i) * Math.cos(i / 4), width * at(i) * Math.sin(i / 4), (27 * i) / LEDS];
  return { strings: [0, 1].map(() => ({ points: Array.from({ length: LEDS }, (_, i) => point(i)) })) };
}
/** A home that has been used for a while. */
before(async () => {
  write('strings', [low, high]);
  write('settings', { brightness: 100 });
  write('layout', measured(6));
  const home = await start();
  await home.playing();
  await eventually('it knows its tree', () => fs.existsSync(path.join(DATA, 'flashing.json')));
  await stop(home.server);
  // Somebody made something, and it was checked for flashing.
  write('profiles', [{ id: 'p-slow', name: 'Slow', effect: 'candles', params: {}, flashes: false }]);
  write('recipes', [{ id: 'r-lake', name: 'Lake', layers: [{ block: 'rings' }], flashes: false }]);
  write('show', { id: 'aurora', params: {}, since: new Date(Date.now() - 60e3).toISOString(), last: null });
  write('timetable', { on: true, slots: [NOW] });
  // One string is on both trees: the later one would be taken off, and the file written.
  write('trees', [{ id: '1', name: 'Hall' }, { id: '2', name: 'Porch' }]);
  write('trees/2/strings', [high]);
  fs.mkdirSync(path.join(DATA, 'effects'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'effects', 'dots.js'), `import { paintBy } from 'magic-fairy-tree';
    export default { title: 'Dots', colors: (time, settings) => paintBy(settings, height => [200 * height, 40, 0]) };`);
  fs.cpSync(DATA, HOME, { recursive: true });
}, { timeout: 120000 });

/** Another version of the program was here before, and the tree was measured since. */
function becomeNew() {
  write('flashing', { ...kept('flashing'), version: '0.0.1' });
  write('layout', measured(5));
}

async function startWithoutWrites(how) {
  const hook = pathToFileURL(path.join(import.meta.dirname, 'help', 'no-writes.js'));
  Object.assign(process.env, { NODE_OPTIONS: `--import=${hook}`, NO_WRITES: DATA, HOW_NOT: how });
  try {
    return await start();
  } finally {
    for (const name of ['NODE_OPTIONS', 'NO_WRITES', 'HOW_NOT']) delete process.env[name];
  }
}

for (const [what, prepare] of [['as it is', () => {}], ['with a new version and another layout', becomeNew]]) {
  for (const how of ['full', 'held']) {
    test(`the folder takes no writes (${how}), ${what}: it starts and plays`, { timeout: 120000 }, async t => {
      fs.rmSync(DATA, { recursive: true });
      fs.cpSync(HOME, DATA, { recursive: true });
      prepare();
      const found = inFolder();
      forget(lamps);
      const home = await startWithoutWrites(how);
      t.after(() => stop(home.server));
      const state = await home.playing();
      assert.equal(state.show.id, 'snow', 'what is due now');
      assert.equal(state.brightness, 60);
      assert.deepEqual(state.unsaved, ['brightness', 'show']);
      assert.deepEqual(state.profiles.map(({ id }) => id), ['p-slow']);
      await eventually('both are lit', () => lamps.every(lamp => flowing(lamp) && lit(lamp)));
      const [other] = (await home.state(2)).strings;
      // A string of two trees is played once. What waits beside a file that is held counts already.
      assert.deepEqual([other.driver, other.detail], how === 'full' ? ['govee', 'overlaps'] : ['simulated', '']);
      await eventually('an effect of one\'s own is tried', async () => (await home.state()).effects.length === 1, 30000, home.said);

      // It does what it is told, and says what it cannot keep.
      assert.equal((await home.post('show', { id: 'galaxy' })).show.id, 'galaxy');
      assert.equal((await home.post('lights', { brightness: 20 })).status, 507);
      assert.equal((await home.state()).brightness, 20, 'darker it gets all the same');
      assert.doesNotMatch(home.said(), /error:|cannot be used|is not played:/);
      await stop(home.server);
      const left = inFolder(), names = how === 'full' ? Object.keys(left) : Object.keys(found);
      assert.deepEqual(Object.fromEntries(names.map(name => [name, left[name]])), found);
    });
  }
}
