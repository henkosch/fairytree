import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { sameId } from '../player/drivers/index.js';
import { openHome } from '../server/home.js';
import { carryOver, layoutFor } from '../server/points.js';
import { openStore } from '../server/store.js';

const string = (n, leds = 200) => ({ driver: 'govee', address: `192.0.2.${n}`, id: `id-${n}`, leds });
const points = (n, leds = 200) => Array.from({ length: leds }, (_, i) => [n + Math.cos(i), Math.sin(i), i / 5]);
const [a, b, c] = [string(1), string(2), string(3)];
const measured = { strings: [{ points: points(1) }, { points: points(2) }], wound: { from: 'top' } };
const whose = layout =>
  layout.strings.map(s => {
    if (s.guessed) return 'guess';
    return s.points === measured.strings[0].points ? 'a' : 'b';
  });

test('every string takes its points along', () => {
  assert.deepEqual(whose(carryOver(measured, [a, b], [b, a])), ['b', 'a']);
  assert.deepEqual(whose(carryOver(measured, [a, b], [b])), ['b']);
  assert.deepEqual(
    whose(carryOver(measured, [a, b], [{ ...b, address: '192.0.2.77' }, a])),
    ['b', 'a'],
    'an id counts more than an address',
  );
  assert.deepEqual(whose(carryOver(measured, [a, b], [{ ...a, leds: 150 }, b])), ['a', 'b'], 'a string cut shorter');
});

test('an id means the same lights with other capitals, and other lights if it is only the end of theirs', () => {
  const id = 'XX:XX:XX:XX:XX:XX:0A:01';
  const [one, other] = [{ ...a, id }, { ...b, id: 'XX:XX:XX:XX:XX:XX:0A:02' }];
  const moved = { ...one, address: '192.0.2.99' };
  assert.deepEqual(whose(carryOver(measured, [one, other], [other, { ...moved, id: id.toLowerCase() }])), ['b', 'a']);
  assert.deepEqual(whose(carryOver(measured, [one, other], [{ ...moved, id: '0a:01' }])), ['guess']);
  assert.ok(sameId(id, id.toLowerCase()));
  for (const wrong of ['0A:01', '', undefined]) assert.ok(!sameId(id, wrong) && !sameId(wrong, id));
  assert.ok(!sameId(undefined, undefined), 'nobody knows them');
});

test('a new string gets a place on the measured tree, and a longer one too', () => {
  const layout = carryOver(measured, [a, b], [a, c, b]);
  const [one, two, three] = whose(layout);
  assert.equal(one, 'a');
  assert.equal(two, 'guess');
  assert.equal(three, 'b');
  assert.equal(layout.strings[1].points.length, 200);
  const all = measured.strings.flatMap(s => s.points);
  const heights = layout.strings[1].points.map(p => p[2]);
  assert.ok(Math.abs(Math.max(...heights) - Math.max(...all.map(p => p[2]))) < 0.1);
  assert.ok(Math.min(...heights) >= -0.01);
  assert.ok(heights[0] > heights[199], 'wound like the others, from the top');
  const middle = layout.strings[1].points.reduce((s, p) => s + p[0], 0) / 200;
  assert.ok(middle > 1 && middle < 2, 'round the same trunk');
  assert.deepEqual(whose(carryOver(measured, [a, b], [{ ...a, leds: 210 }, b])), ['guess', 'b']);
});

test('all strings taken away and put back find their points again', () => {
  const none = JSON.parse(JSON.stringify(carryOver(measured, [a, b], [])));
  const back = carryOver(none, [], [b, a]);
  assert.deepEqual(
    back.strings.map(s => s.points[0][0]),
    [3, 2],
  );
});

test('without a layout: the ready-made tree if it fits, else one for our strings', () => {
  assert.equal(layoutFor(null, [a, b]), null);
  assert.equal(layoutFor(null, [a]), null);
  assert.deepEqual(
    layoutFor(null, [string(1, 100), string(2, 100), string(3, 50)]).strings.map(s => s.points.length),
    [100, 100, 50],
  );
  assert.deepEqual(whose(layoutFor(measured, [a, b, c])), ['a', 'b', 'guess']);
});

test('LEDs wired to this computer have no address, and hang on one tree all the same', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-points-'));
  const store = openStore(folder);
  const wired = { name: '', driver: 'raspberry', leds: 50 };
  const simulated = { name: '', driver: 'simulated', leds: 50 };
  store.write('trees', [{ id: '1' }, { id: '2' }]);
  store.write('strings', [wired, simulated]);
  fs.mkdirSync(path.join(folder, 'trees', '2'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'trees', '2', 'strings.json'), JSON.stringify([wired, simulated]));
  const home = openHome(store, { version: '1.0.0', plays: false });
  t.after(async () => {
    await home.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const driversOf = id => home.treeOf(id).strings().map(({ driver }) => driver);
  assert.deepEqual([driversOf('1'), driversOf('2')], [['raspberry', 'simulated'], ['simulated']]);
});
