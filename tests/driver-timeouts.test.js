/* A driver that never comes to an end keeps nobody waiting. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { withTimeouts } from '../player/drivers/lib/driver-timeouts.js';
import { findDrivers } from '../player/drivers/index.js';

const never = () => new Promise(() => {});
const settled = () => new Promise(done => setImmediate(done));
/** What became of a promise so far. */
function watched(promise) {
  const seen = { now: 'waiting' };
  promise.then(
    value => Object.assign(seen, { now: 'done', value }),
    e => Object.assign(seen, { now: 'error', message: e.message }),
  );
  return seen;
}
async function pass(t, seconds) {
  for (let i = 0; i < seconds; i++) t.mock.timers.tick(1000);
  await settled();
}

test('each call has its limit, and says which one it was', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const [driver] = withTimeouts([
    { id: 'mine', open: async () => ({ start: never, stop: never, health: never }), discover: never },
  ]);
  assert.equal(driver.id, 'mine');
  assert.equal(driver.available, undefined);
  const string = await driver.open({});
  const calls = [string.start(), string.stop(), string.health(), driver.discover()].map(watched);
  await pass(t, 14);
  assert.deepEqual(calls.map(({ now }) => now), ['waiting', 'waiting', 'waiting', 'waiting']);
  await pass(t, 1);
  assert.deepEqual(calls.map(({ now }) => now), ['error', 'error', 'waiting', 'waiting']);
  assert.match(calls[0].message, /"mine": start\(\) did not come to an end in 15 s/);
  await pass(t, 15);
  assert.deepEqual(calls.map(({ now }) => now), ['error', 'error', 'error', 'error']);
});

test('a slow login is waited for, also over a night in which the computer slept', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let answer;
  const health = () => new Promise(done => (answer = done));
  const [driver] = withTimeouts([{ id: 'mine', open: async () => ({ health }) }]);
  const call = watched((await driver.open({})).health());
  await pass(t, 25);
  // It wakes up after eight hours: that is one step, and not all of them.
  t.mock.method(performance, 'now', () => 8 * 3600e3);
  await pass(t, 1);
  assert.equal(call.now, 'waiting');
  answer({ ok: true });
  await settled();
  assert.deepEqual(call, { now: 'done', value: { ok: true } });
});

test('a string that opens too late is closed again; what it says of itself stays alive', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let isClosed = false;
  let answer;
  let leds = 5;
  const string = {
    get leds() {
      return leds;
    },
    start() {
      return this.leds;
    },
  };
  const [late, good] = withTimeouts([
    { id: 'late', open: () => new Promise(done => (answer = done)) },
    { id: 'good', open: async () => string },
  ]);
  const call = watched(late.open({}));
  await pass(t, 15);
  assert.equal(call.now, 'error');
  answer({ close: () => (isClosed = true) });
  await settled();
  assert.ok(isClosed);
  const opened = await good.open({});
  leds = 7;
  assert.deepEqual([opened.leds, await opened.start()], [7, 7]);
});

test('a file that is no driver is left out, and a driver that is frozen works', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mft-drivers-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  fs.writeFileSync(path.join(folder, 'package.json'), '{ "type": "module" }');
  fs.writeFileSync(path.join(folder, 'helper.js'), 'export const add = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(folder, 'frozen.js'),
    'export default Object.freeze({ id: "frozen", open: async () => ({ leds: 3, health: async () => ({ ok: true }) }) });\n');
  const said = [];
  const [driver, ...others] = withTimeouts(await findDrivers(text => said.push(text), [folder]));
  assert.deepEqual([driver.id, others], ['frozen', []]);
  assert.deepEqual(await (await driver.open({})).health(), { ok: true });
  assert.match(said.join(), /helper\.js is no driver/);
});
