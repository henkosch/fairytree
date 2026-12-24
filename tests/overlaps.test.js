/* Which strings may not be played together (player/supervisor/overlaps.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { findDrivers } from '../player/drivers/index.js';
import { overlapsAmong, setAside } from '../player/supervisor/overlaps.js';

const drivers = await findDrivers();
const AT = '192.0.2.7', ELSEWHERE = '192.0.2.8';
const dmx = (universe, more) => ({ driver: 'e131', address: AT, leds: 100, universe, ...more });
const node = (id, address, universe) => ({ driver: 'artnet', id, address, leds: 100, universe });
/** Which of the strings are set aside, tree by tree. */
const aside = (...trees) => setAside(trees, drivers).map(entries => entries.map(entry => !!entry.isAside));

test('the later one of two that share a part of a controller is set aside, also on another tree', () => {
  assert.deepEqual(aside([dmx(1), dmx(1), dmx(2)]), [[false, true, false]]);
  assert.deepEqual(aside([dmx(1, { leds: 200 }), dmx(2)], [dmx(2), dmx(3)]), [[false, true], [true, false]]);
  assert.deepEqual(aside([dmx(1), dmx(1, { address: ELSEWHERE })]), [[false, false]]);
  // One that is not played is in nobody's way.
  assert.deepEqual(aside([dmx(1), dmx(1, { leds: 200 }), dmx(2)]), [[false, true, false]]);
  assert.deepEqual(aside([{ driver: 'raspberry', leds: 50 }], [{ driver: 'raspberry', leds: 50 }]), [[false], [true]]);
});

test('the same lights twice are played once', () => {
  const lamp = { driver: 'govee', address: AT, leds: 100 };
  assert.deepEqual(aside([lamp, { ...lamp, name: 'Again' }]), [[false, true]]);
  const [low, high] = ['aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:02'].map(id => ({ ...lamp, id }));
  assert.deepEqual(aside([low, high]), [[false, false]], 'one of the addresses is an old one: it is looked for');
  assert.deepEqual(aside([low, { ...low, address: ELSEWHERE }]), [[false, true]]);
});

test('boxes that say who they are go by that, for an address may be an old one', () => {
  const [one, two] = ['aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:02'];
  assert.deepEqual(aside([node(one, AT, 0), node(two, AT, 0)]), [[false, false]]);
  assert.deepEqual(aside([node(one, AT, 0), node(one, ELSEWHERE, 0), node(one, ELSEWHERE, 1)]), [[false, true, false]]);
});

test('strings that are made up, or that no driver understands, are in nobody’s way', () => {
  const made = { driver: 'simulated', leds: 100 };
  assert.deepEqual(aside([made, made], [made]), [[false, false], [false]]);
  assert.deepEqual(aside([{ driver: 'gone' }, { driver: 'gone' }, dmx('x'), dmx('x')])[0].slice(0, 2), [false, false]);
});

test('one that is set aside is still the same otherwise', () => {
  const [[first, second]] = setAside([[dmx(1), dmx(1, { name: 'Second' })]], drivers);
  assert.deepEqual([first, second], [dmx(1), { ...dmx(1, { name: 'Second' }), isAside: true }]);
});

test('of several strings it is said which share a part of a controller', () => {
  assert.deepEqual(overlapsAmong([dmx(1, { leds: 200 }), dmx(2), dmx(3), node(null, AT, 1)], drivers), [[1], [0], [], []]);
  const box = 'aa:bb:cc:00:00:01';
  assert.deepEqual(overlapsAmong([node(box, AT, 0), node(box, ELSEWHERE, 0)], drivers), [[1], [0]], 'the same box, wherever it is');
  assert.deepEqual(overlapsAmong([dmx('x'), dmx('x'), { driver: 'gone' }, { driver: 'gone' }], drivers).slice(2), [[], []]);
});
