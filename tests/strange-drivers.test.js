/* A driver that somebody wrote may answer anything, or fail: the others are not kept from being set up, and what
 * goes to the server is plain data all the same (player/supervisor/driver-info.js, player/supervisor/discovery.js,
 * player/plain-copy.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkString, driverInfo, whichAreAvailable } from '../player/supervisor/driver-info.js';
import { openPlayer } from '../player/index.js';
import { openDiscovery } from '../player/supervisor/discovery.js';
import { overlapsAmong } from '../player/supervisor/overlaps.js';
import { plainCopy } from '../player/plain-copy.js';
import { log, recentLog } from '../shared/node/log.js';

const fails = what => () => {
  throw what;
};
const good = {
  id: 'good',
  name: 'Good lights',
  settings: [{ key: 'leds' }],
  help: 'Switch them on.',
  discover: async () => [{ id: 'x', address: '192.0.2.1', leds: 9, tell() {} }],
  open: async () => ({ close() {} }),
  occupies: ({ universe }) => [universe],
};
const bad = {
  id: 'bad',
  settings: [{ key: 'leds', check() {} }],
  get help() {
    throw new Error('no help');
  },
  available: fails(new Error('nobody knows')),
  discover: async () => 'nothing',
  open: fails('not today'),
  occupies: fails(new Error('no parts')),
};

test('what they say about themselves is plain, and one that fails is there all the same', async () => {
  const endless = [{ key: 'leds' }];
  endless.push(endless);
  const about = plainCopy(driverInfo([good, { ...good, id: 'endless', settings: endless }, bad]));
  assert.deepEqual(about, JSON.parse(JSON.stringify(about)));
  assert.deepEqual(about.map(({ id, help, settings }) => [id, help, settings]), [
    ['good', { en: ['Switch them on.'] }, [{ key: 'leds' }]],
    ['endless', { en: ['Switch them on.'] }, [{ key: 'leds' }, null]],
    ['bad', {}, [{ key: 'leds' }]],
  ]);
  assert.deepEqual(await whichAreAvailable([good, bad, { id: 'no', available: async () => false }]), { good: true, bad: true, no: false });
});

test('whatever goes through the door is what JSON can hold, and only that', () => {
  const date = new Date(0), given = { a: [1, 'x', null, true, undefined, () => 1], b: undefined, c: NaN, d: new Map([[1, 2]]), e: date, f: 1n };
  assert.deepEqual(plainCopy(given), { a: [1, 'x', null, true, null, null], c: null, d: {}, e: {} });
  const twice = { x: 1 };
  assert.deepEqual(plainCopy([twice, twice]), [{ x: 1 }, { x: 1 }], 'the same one twice is no circle');
  assert.notEqual(plainCopy(given.a), given.a);
});

test('a string that a driver cannot use has a problem', async () => {
  const check = string => checkString([good, bad], string);
  assert.equal(await check({ driver: 'good' }), null);
  assert.deepEqual(await check({ driver: 'bad' }), { key: null, message: 'not today' });
  assert.equal((await check({ driver: 'gone' })).key, 'driver');
});

test('a driver that cannot say what a string uses up is in nobody’s way', () => {
  const strings = [{ driver: 'good', universe: 3 }, { driver: 'good', universe: 3 }, { driver: 'bad' }, { driver: 'bad' }];
  assert.deepEqual(overlapsAmong(strings, [good, bad]), [[1], [0], [], []]);
});

test('a search finds what the others say', async t => {
  t.mock.method(console, 'log', () => {});
  const { found } = plainCopy(await openDiscovery([bad, good]).search());
  assert.deepEqual(found, [{ driver: 'good', id: 'x', address: '192.0.2.1', leds: 9 }]);
});

test('the player keeps the ids of the lights that it hears of out of the log itself', async t => {
  t.mock.method(console, 'log', () => {});
  await openPlayer({ onEvent() {} }).checkString({ driver: 'gone', id: 'Aunt-Mary-7' });
  log('found Aunt-Mary-7 again');
  assert.match(recentLog(), /found \(hidden\) again/);
});
