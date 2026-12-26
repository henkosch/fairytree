/* Whoever moves a line sends where it is, but not every step of it (frontend/panels/light-shows/sampler.js). With a
 * clock that the test moves on. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openSampler } from '../frontend/panels/light-shows/sampler.js';

/** A network that takes `takes_ms` for each, and what arrived there: [when, value]. `troubles` has an error for each
 * that fails, one after the other. */
function openSending(t, { takes_ms = 0, troubles = [], every_ms = 100 } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 1000;
  t.mock.method(performance, 'now', () => time);
  const sent = [];
  const sampler = openSampler({
    every_ms: () => every_ms,
    send(value) {
      sent.push([time - 1000, value]);
      const trouble = troubles.shift() ?? null;
      return new Promise((arrived, failed) => setTimeout(() => (trouble ? failed(trouble) : arrived()), takes_ms));
    },
  });
  async function pass(ms, each = () => {}) {
    for (let i = 0; i < ms; i++) {
      each(i);
      time++;
      t.mock.timers.tick(1);
      await new Promise(setImmediate);
    }
  }
  return { sampler, sent, pass };
}
const refused = Object.assign(new Error('no'), { refused: true });

test('no more a second than asked for, always the newest, and the last one arrives', async t => {
  const { sampler, sent, pass } = openSending(t, { takes_ms: 5 });
  await pass(950, i => sampler.offer(i));
  assert.deepEqual(sent.map(([at]) => at), [0, 100, 200, 300, 400, 500, 600, 700, 800, 900]);
  sampler.offer(5000);
  const isDone = sampler.finish();
  await pass(200);
  assert.equal(await isDone, null);
  assert.equal(sent.at(-1)[1], 5000);
  for (const [at, value] of sent.slice(1, -1)) assert.ok(at - value <= 1, `${value} at ${at}`);
});

test('on a slow network only one is on its way at a time', async t => {
  const { sampler, sent, pass } = openSending(t, { takes_ms: 250 });
  await pass(900, i => sampler.offer(i));
  assert.deepEqual(sent.map(([at]) => at), [0, 250, 500, 750]);
  const isDone = sampler.finish();
  await pass(600);
  assert.equal(await isDone, null);
  assert.equal(sent.at(-1)[1], 899);
});

test('the same place once more is nothing new, but after the end it is', async t => {
  const { sampler, sent, pass } = openSending(t);
  for (const value of [7, 7]) {
    sampler.offer(value);
    await pass(150);
  }
  assert.equal(sent.length, 1);
  await sampler.finish();
  sampler.offer(7);
  await pass(150);
  assert.equal(sent.length, 2);
});

test('after a refusal nothing more goes until it begins anew', async t => {
  const { sampler, sent, pass } = openSending(t, { troubles: [refused] });
  await pass(500, i => sampler.offer(i));
  assert.equal(await sampler.finish(), refused);
  assert.equal(sent.length, 1);
  sampler.offer(900);
  await pass(150);
  assert.equal(await sampler.finish(), null);
  assert.equal(sent.length, 2);
});

test('one that got lost is sent again, but not for ever', async t => {
  const lost = new Error('nobody answers');
  const { sampler, sent, pass } = openSending(t, { troubles: [lost, null, lost, lost, lost] });
  sampler.offer(1);
  let isDone = sampler.finish();
  await pass(1000);
  assert.deepEqual([await isDone, sent.map(([, value]) => value)], [null, [1, 1]]);
  sampler.offer(2);
  isDone = sampler.finish();
  await pass(2000);
  assert.deepEqual([await isDone, sent.length], [lost, 5]);
});
