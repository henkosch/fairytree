/* Which pictures go to the real tree while somebody writes an effect, and how
 * they blend in (frontend/panels/code/timeline.js), with a made-up clock. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openBlending, openTimeline } from '../frontend/panels/code/timeline.js';

const LEAD = 24;

test('pictures are made a little ahead of the server, each once and in their order', () => {
  const timeline = openTimeline(LEAD);
  let now = 5000;
  let wanted = 0;
  for (let i = 0; i < 40; i++) {
    const batch = timeline.batch(now, now);
    if (!batch.isTooEarly) {
      assert.equal(batch.from, wanted);
      wanted += batch.count;
      // The first one is due when the lead is over.
      timeline.arrived(batch, now - 5000 - LEAD, now);
    }
    now += 3;
  }
  const due = now - 5000 - LEAD;
  assert.ok(wanted > due && wanted <= due + LEAD, `${wanted} are made, ${due} is due`);
});

test('the tree shows the moment of the screen: small steps are left alone, a jump is one', () => {
  const timeline = openTimeline(LEAD);
  const first = timeline.batch(100, 1000);
  assert.deepEqual([first.from, first.first, first.isJump], [0, 1000 + LEAD, true]);
  timeline.arrived(first, 0, 110);
  const second = timeline.batch(112, 1000 + LEAD + 2);
  assert.deepEqual([second.from, second.isJump], [15, false]);
  assert.equal(second.first - second.from, first.first, 'it goes on');
  timeline.arrived(second, 4, 114);
  assert.equal(timeline.batch(126, 5000).isJump, true, 'the screen shows another moment');
});

test('after a gap it goes on with pictures that still arrive in time', () => {
  const timeline = openTimeline(LEAD);
  timeline.arrived(timeline.batch(0, null), 0, 0);
  const late = timeline.batch(500, null);
  assert.ok(late.from > 500 && late.isJump);
});

test('a change blends in from the last picture that was sent; without a picture that one stands', () => {
  const blending = openBlending(3);
  const plain = (value, count) => new Uint8Array(3 * count).fill(value);
  blending.begin(0);
  const first = blending.mix(plain(100, 2), 0, 2);
  assert.deepEqual([...first], [100, 100, 100, 100, 100, 100], 'there is nothing to blend out of');
  blending.sent(first);
  blending.change();
  blending.begin(2);
  const next = blending.mix(plain(200, 30), 2, 30);
  assert.deepEqual([next[0], next[3 * 14], next.at(-1)], [103, 150, 200]);
  blending.sent(next);
  blending.begin(32);
  assert.deepEqual([...blending.mix(null, 32, 1)], [200, 200, 200]);
});
