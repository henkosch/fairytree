/* From an empty install to a playing tree, only with what the page can ask. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { flowing, forget, made, picture } from './help/made-up-tree.js';
import { DATA, kept, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const lamps = [made(1), made(2)];
const [one, two] = lamps;
const entry = (lamp, name) => ({ name, driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 });
const setup = () => tree.get('setup');
/** Puts a layout there as a scan would, the whole file at once. Windows refuses while the server reads the old one. */
async function putLayout(layout) {
  const file = path.join(DATA, 'layout.json');
  fs.writeFileSync(file + '.new', JSON.stringify(layout));
  await eventually('Windows lets go of the old one', () => {
    try {
      fs.renameSync(file + '.new', file);
      return true;
    } catch {
      return false;
    }
  });
}
/** Saves as the page does: to the state it has just seen. */
const save = async change => tree.post('setup', { revision: (await setup()).revision, ...change });
let tree;
// A driver of the owner's own, in the data folder. The tests' other folder of drivers would take its place.
delete process.env.TREE_DRIVERS;
fs.mkdirSync(path.join(DATA, 'drivers'), { recursive: true });
fs.writeFileSync(
  path.join(DATA, 'drivers', 'mine.js'),
  `export default {
  id: 'mine', name: 'My lights', settings: [{ key: 'leds', label: 'LEDs', required: true }, { key: 'port', label: 'Port' }],
  help: { en: ['Turn the red knob.', 5], hu: 'Tekerd el a piros gombot.', de: [] },
  async discover() { return []; },
  async open({ leds }) { return { leds, fps: 30, async start() {}, paint() {}, async stop() {}, async health() { return { ok: true, detail: '' }; }, close() {} }; },
};`,
);
before(async () => {
  await Promise.all(lamps.map(l => l.power()));
  tree = await start();
  await tree.playing();
});
after(() => Promise.all(lamps.map(l => l.power(false))));

test('the search finds the lights, and one can be made to blink', { timeout: 120000 }, async () => {
  assert.equal((await tree.state()).set_up, false);
  const empty = await (await fetch(tree.url + 'api/setup')).json();
  assert.deepEqual(empty.strings, []);
  assert.equal(empty.wound, null);
  assert.equal(empty.measured, false);
  assert.ok(empty.drivers.find(d => d.id === 'govee').settings.some(s => s.key === 'address' && s.required));
  // How to make lights ready to be found is the driver's to say, not the page's.
  assert.deepEqual(empty.drivers.find(d => d.id === 'mine').help, {
    en: ['Turn the red knob.'],
    hu: ['Tekerd el a piros gombot.'],
  });
  assert.ok(empty.drivers.find(d => d.id === 'govee').help.hu.some(step => step.includes('LAN Control')));
  assert.deepEqual(empty.drivers.find(d => d.id === 'simulated').help, {});

  const { found, port_taken } = await tree.post('setup/search', {});
  assert.equal(port_taken, false);
  assert.deepEqual(
    found.map(f => [f.driver, f.address, f.id, f.leds]).sort(),
    lamps.map(l => ['govee', l.address, l.id, 200]),
  );
  assert.deepEqual(
    (await tree.post('setup/search', { address: two.address })).found.map(f => f.id),
    [two.id],
  );
  assert.deepEqual((await tree.post('setup/search', { address: '127.0.0.5' })).found, []);
  assert.equal((await tree.post('setup/search', { address: 'a b' })).status, 400);
  for (const address of ['nowhere.invalid', '8.8.8.8', '134744072']) {
    assert.equal((await tree.post('setup/search', { address })).status, 400, address);
  }

  forget(lamps);
  assert.equal((await tree.post('setup/blink', entry(two))).status, 200);
  await eventually('it blinks', () => new Set(two.frames.map(f => f.rgb.some(v => v))).size === 2);
  await eventually('and is left alone again', () => two.streaming === 0);
  assert.equal(one.frames.length, 0);
});

test('saving puts the strings on the tree at once, with a tree wound like theirs', { timeout: 120000 }, async () => {
  // One of them still blinks: the end of that must not switch it off again.
  forget(lamps);
  assert.equal((await tree.post('setup/blink', entry(two))).status, 200);
  await eventually('it blinks', () => two.frames.length > 0);
  let off = 0;
  const hear = two.packet;
  two.packet = function (p) {
    hear.call(this, p);
    if (p[3] === 0xb1 && !p[4]) off++;
  };
  const answer = await save({
    strings: [entry(one, ' Low '), entry(two)],
    wound: { from: 'top', turns: 5, clockwise: true, junk: 1 },
  });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.wound, { turns: 5, from: 'top', stacked: false, clockwise: true });
  assert.equal(answer.strings[0].name, 'Low');
  assert.equal(answer.measured, false);
  await eventually('both play', () => lamps.every(flowing));
  const state = await tree.playing();
  assert.deepEqual(
    state.strings.map(s => [s.driver, s.name, s.leds, s.points]),
    [
      ['govee', 'Low', 200, 200],
      ['govee', '', 200, 200],
    ],
  );
  await pause(4500);
  delete two.packet;
  assert.equal(off, 0);
  assert.equal(state.set_up, true);
  assert.deepEqual(kept('strings'), [entry(one, 'Low'), entry(two, '')]);
  const layout = await (await fetch(tree.url + 'api/layout')).json();
  assert.ok(layout.strings[0].points[0][2] > layout.strings[0].points[199][2], 'from the top');
  assert.doesNotMatch(await (await fetch(tree.url + 'api/log')).text(), /127\.0\.0\.2/);
});

test('another order, and one that is played blinks where it is', { timeout: 120000 }, async () => {
  await tree.post('show', { id: 'levels' });
  assert.equal((await save({ strings: [entry(two), entry(one)] })).status, 200);
  forget(lamps);
  await eventually('both play', () => lamps.every(flowing));
  await tree.playing();
  assert.equal((await tree.post('setup/blink', entry(one))).status, 200);
  await eventually('the whole string', () => picture(one).every(v => v > 100));
  assert.ok(!picture(two).every(v => v > 100));
});

test('a string less gets its own mode back, and the other plays on', { timeout: 120000 }, async () => {
  assert.equal((await save({ strings: [entry(one)] })).status, 200);
  await eventually('string two is free', () => two.streaming === 0);
  forget(lamps);
  await eventually('string one plays', () => flowing(one));
  assert.equal(two.frames.length, 0);
  assert.equal((await tree.state()).strings.length, 1);
});

test('a Govee string of 300 LEDs plays, with a colour for every two', { timeout: 120000 }, async () => {
  const long = { ...entry(one), leds: 300 };
  assert.equal((await save({ strings: [long] })).status, 200);
  await eventually('150 colours', () => one.frames.at(-1)?.rgb.length === 450);
  assert.deepEqual(one.faults, []);
  const [{ leds, sharing }] = (await tree.playing()).strings;
  assert.deepEqual([leds, sharing], [300, 2]);

  // To the phone every two of them are one light: 150 numbers, and none is lost by sharing a colour.
  const { cycle_s: whole_s } = await tree.post('scan/pattern', { on: true });
  assert.equal(whole_s, (4 + 2 * 9) * 0.25);
  const levelsIn = frames => new Set(frames.flatMap(({ rgb }) => [...rgb.filter((_, i) => i % 3 === 0)]));
  await eventually('only on and off for two seconds, once it has faded in', () => levelsIn(one.frames.slice(-60)).size === 2);
  await tree.post('scan/pattern', { on: false });
  assert.equal((await save({ strings: [entry(one)] })).status, 200);
});

test('what cannot work is refused, and changes nothing', async () => {
  const strings = await (await fetch(tree.url + 'api/setup')).json();
  for (const bad of [
    undefined,
    {},
    [null],
    [{ driver: 'nonsense' }],
    [{ driver: 'govee', leds: 200 }],
    [{ ...entry(one), leds: '200' }],
    [{ ...entry(one), leds: 2001 }],
    [{ ...entry(one), leds: 1e9 }],
    [entry(one), entry(one)],
    [{ ...entry(one), address: { a: 1 } }],
    [{ ...entry(one), address: 'http://1.2.3/x y' }],
    [{ ...entry(one), address: 'a.name' }],
    [{ ...entry(one), address: '8.8.8.8' }],
    Array(60).fill(entry(one)),
    Array.from({ length: 5 }, () => ({ driver: 'simulated', leds: 1500 })),
  ]) {
    const answer = await save({ strings: bad });
    assert.equal(answer.status, 400, JSON.stringify(bad)?.slice(0, 80));
  }
  assert.equal((await tree.post('setup/blink', { driver: 'govee' })).status, 400);
  assert.deepEqual(await (await fetch(tree.url + 'api/setup')).json(), strings);
});

test(
  'without any string it is the simulated tree again; and a measured tree stays measured',
  { timeout: 120000 },
  async () => {
    assert.equal((await save({ strings: [] })).status, 200);
    assert.ok((await tree.playing()).strings.every(s => s.driver === 'simulated'));
    assert.equal((await tree.state()).set_up, false);
    const { strings } = kept('layout');
    await putLayout({ strings });
    assert.equal((await save({ strings: [entry(one)] })).measured, true);
    assert.equal(kept('layout').strings.length, 1);
  },
);

test(
  'a measured string keeps its own points in any order, and a new one gets a place',
  { timeout: 120000 },
  async () => {
    const points = z => Array.from({ length: 200 }, (_, i) => [Math.cos(i), Math.sin(i), z + i / 200]);
    assert.equal((await save({ strings: [entry(one), entry(two)] })).status, 200);
    await putLayout({ strings: [{ points: points(0) }, { points: points(5) }] });
    assert.equal((await save({ strings: [entry(two), entry(one)] })).measured, true);
    const lows = async () => (await (await fetch(tree.url + 'api/layout')).json()).strings.map(s => s.points[0][2]);
    assert.deepEqual(await lows(), [5, 0]);
    const answer = await save({ strings: [entry(one), { driver: 'simulated', name: 'new', leds: 60 }] });
    assert.equal(answer.measured, true);
    assert.deepEqual(answer.unmeasured, [1]);
    assert.equal((await lows())[0], 0);
    assert.deepEqual(
      (await tree.playing()).strings.map(s => s.points),
      [200, 60],
    );
  },
);

test('a driver in data/drivers plays, and keeps the settings it lists', { timeout: 120000 }, async () => {
  assert.equal((await save({ strings: [{ driver: 'mine', leds: 30, port: 7, other: 1 }] })).status, 200);
  assert.deepEqual(kept('strings'), [{ name: '', driver: 'mine', leds: 30, port: 7 }]);
  assert.deepEqual(
    (await tree.playing()).strings.map(s => [s.driver, s.leds]),
    [['mine', 30]],
  );
});

test('the scan knows what was said here, and videos of another order do not count', { timeout: 120000 }, async () => {
  const scan = async () => (await fetch(tree.url + 'api/scan/state')).json();
  assert.equal(
    (
      await save({
        strings: [entry(one), entry(two)],
        wound: { from: 'top', clockwise: true, stacked: true },
        anew: true,
      })
    ).status,
    200,
  );
  assert.deepEqual((await scan()).wound, { from: 'top', stacked: true, clockwise: true });
  assert.deepEqual(
    (await save({ strings: [entry(one), entry(two)], wound: { from: 'top' } })).wound,
    { from: 'top', stacked: false },
    'what was not said is not made up',
  );
  const { id } = await tree.post('scan/video', { name: 'v.mov', size: 100000 });
  assert.equal((await save({ strings: [entry(one, 'only a name'), entry(two)] })).status, 200);
  assert.deepEqual(
    (await scan()).videos.map(v => v.id),
    [id],
  );
  assert.equal((await save({ strings: [entry(two), entry(one)] })).status, 200);
  assert.deepEqual((await scan()).videos, []);
});

test(
  'a measured tree wound anew by mistake can be had back, for the strings as they are',
  { timeout: 120000 },
  async () => {
    const points = z => Array.from({ length: 200 }, (_, i) => [Math.cos(i), Math.sin(i), z + i / 200]);
    await putLayout({ strings: [{ points: points(0) }, { points: points(5) }] }); // two, one
    assert.equal(
      (await save({ strings: [entry(one), entry(two)], wound: { from: 'top' }, anew: true })).measured,
      false,
    );
    await tree.post('scan/back', {});
    assert.deepEqual(
      (await (await fetch(tree.url + 'api/layout')).json()).strings.map(s => s.points[0][2]),
      [5, 0],
    );
    assert.equal((await setup()).measured, true);
  },
);

test('on a new layout it is measured again which effects flash, and only then', { timeout: 120000 }, async () => {
  const measuredOn = () => (fs.existsSync(path.join(DATA, 'flashing.json')) ? kept('flashing').tree : null);
  const earlier = measuredOn();
  assert.equal(
    (await save({ strings: [entry(one), entry(two)], wound: { from: 'top', turns: 7 }, anew: true })).status,
    200,
  );
  await eventually('its own tree', () => measuredOn() !== earlier);
  const first = measuredOn();
  assert.equal((await save({ strings: [entry(one, 'another name'), entry(two)] })).status, 200);
  await pause(500);
  assert.equal(measuredOn(), first, 'a name changes nothing about it');
  assert.equal((await save({ strings: [entry(one), entry(two)], wound: { from: 'bottom', turns: 4 } })).status, 200);
  await eventually('another tree after the setup', () => measuredOn() !== first);
  const second = measuredOn();
  await tree.post('scan/by_hand', {
    strings: [
      [0, 60, 120, 180],
      [0, 60, 120, 180],
    ],
    clockwise: false,
    stacked: false,
    width: 0.5,
  });
  await eventually('and after the scan', () => measuredOn() !== second);
});

test(
  'a tree measured in the meantime is not thrown away by an older panel, or without a word',
  { timeout: 120000 },
  async () => {
    const points = z => Array.from({ length: 200 }, (_, i) => [Math.cos(i), Math.sin(i), z + i / 200]);
    const strings = [entry(one), entry(two)];
    const wound = { from: 'top' };
    assert.equal((await save({ strings, wound, anew: true })).status, 200);
    const { revision } = await setup(); // the panel is open, with the questions about the winding
    await putLayout({ strings: [{ points: points(0) }, { points: points(5) }] });
    const late = await tree.post('setup', { revision, strings, wound });
    assert.equal(late.status, 409);
    assert.equal(late.error, 'changed meanwhile');
    assert.equal(late.now.measured, true);
    const silent = await save({ strings, wound });
    assert.equal(silent.status, 409);
    assert.equal(silent.error, 'measured');
    assert.equal((await save({ strings: [entry(one, 'a name'), entry(two)] })).measured, true);
    assert.equal(kept('layout').strings[1].points[0][2], 5);
  },
);

test('two people at it: the later one is told, and nothing of the first is lost', async () => {
  const mine = await setup();
  const theirs = await setup();
  assert.equal((await tree.post('setup', { revision: theirs.revision, strings: [entry(one, 'theirs')] })).status, 200);
  const answer = await tree.post('setup', { revision: mine.revision, strings: [entry(two, 'mine')] });
  assert.equal(answer.status, 409);
  assert.equal(answer.error, 'changed meanwhile');
  assert.equal(answer.now.strings[0].name, 'theirs');
  assert.equal(kept('strings')[0].name, 'theirs');
  assert.equal((await tree.post('setup', { strings: [] })).status, 409);
});

test('a string that does not answer is not said to blink', { timeout: 120000 }, async () => {
  await one.power(false);
  assert.deepEqual(await tree.post('setup/blink', entry(one)), { status: 409, error: 'no answer' });
  assert.equal((await tree.post('setup/blink', { ...entry(two), address: '127.0.0.5' })).status, 409);
  await one.power();
});

test('saving while a string is slow to say who it is loses nothing', { timeout: 120000 }, async () => {
  for (const l of lamps) l.delay = 400;
  for (let k = 0; k < 6; k++) {
    const names = [`a${k}`, `b${k}`];
    // Without an id, so that it is asked for one, and the answer comes after the next save.
    const strings = (k % 2 ? [two, one] : [one, two]).map((l, i) => {
      const { id, ...rest } = entry(l, names[i]);
      return rest;
    });
    assert.equal((await save({ strings })).status, 200);
    await pause(150 * k);
    assert.deepEqual(
      kept('strings').map(s => [s.name, s.address]),
      strings.map(s => [s.name, s.address]),
      `round ${k}`,
    );
  }
  await eventually('both know who they are', () => kept('strings').every(s => s.id));
  assert.deepEqual(
    kept('strings').map(s => [s.name, s.id]),
    [
      ['a5', two.id],
      ['b5', one.id],
    ],
  );
  for (const l of lamps) l.delay = 0;
});
