/* A driver that somebody wrote may answer anything, or fail: the others are not kept from being set up, and what
 * goes to the server is plain data all the same (player/about-drivers.js, player/lights-around.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { aboutDrivers, checkString, whichAreAvailable } from '../player/about-drivers.js';
import { openLightsAround } from '../player/lights-around.js';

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

test('what they say about themselves is plain, and one that fails is there all the same', async t => {
  t.mock.method(console, 'log', () => {});
  const endless = [];
  endless.push(endless);
  const about = aboutDrivers([good, { ...good, id: 'endless', settings: endless }, bad]);
  assert.deepEqual(about, structuredClone(about));
  assert.deepEqual(about.map(({ id, help, settings }) => [id, help, settings]), [
    ['good', { en: ['Switch them on.'] }, [{ key: 'leds' }]],
    ['bad', {}, [{ key: 'leds' }]],
  ]);
  assert.deepEqual(await whichAreAvailable([good, bad, { id: 'no', available: async () => false }]), { good: true, bad: true, no: false });
});

test('a string that a driver cannot use has a problem, and one that it can use has parts', async () => {
  const check = string => checkString([good, bad, { ...good, id: 'half', occupies: bad.occupies }], string);
  assert.deepEqual(await check({ driver: 'good', universe: 3 }), { problem: null, parts: ['3'] });
  assert.deepEqual(await check({ driver: 'bad' }), { problem: { key: null, message: 'not today' }, parts: [] });
  assert.deepEqual(await check({ driver: 'half' }), { problem: null, parts: [] });
  assert.equal((await check({ driver: 'gone' })).problem.key, 'driver');
});

test('a search finds what the others say, without what no network could carry', async t => {
  t.mock.method(console, 'log', () => {});
  const { found } = await openLightsAround([bad, good]).search();
  assert.deepEqual(found, [{ driver: 'good', id: 'x', address: '192.0.2.1', leds: 9 }]);
});
