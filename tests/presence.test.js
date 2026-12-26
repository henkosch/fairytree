/* Who is there on the event channel (server/lib/presence.js), on a made-up clock. How a page says it:
 * event-channel.test.js; over real connections: event-channel.real.js. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openPresence } from '../server/lib/presence.js';

function presenceOf(t) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const now = { time: 100, gone: [], ended: 0 };
  const presence = openPresence({ clock: () => now.time });
  presence.listen(who => now.gone.push(who));
  return Object.assign(now, {
    presence,
    connect: who => presence.connect(who, () => now.ended++),
    /** So many seconds pass; whoever is among `answering` answers every four. */
    pass(seconds, ...answering) {
      for (let i = 1; i <= seconds; i++) {
        now.time++;
        if (i % 4 === 0) answering.forEach(who => presence.hear(who));
        t.mock.timers.tick(1000);
      }
    },
  });
}

test('a page is there for as long as it is connected and answers, and nobody hears of a short gap', t => {
  const now = presenceOf(t);
  const close = now.connect('kitchen');
  now.pass(120, 'kitchen');
  close();
  now.pass(9);
  const closeNext = now.connect('kitchen');
  now.pass(20, 'kitchen');
  // The next answer begins before the last one is over.
  const closeLast = now.connect('kitchen');
  closeNext();
  now.pass(60, 'kitchen');
  assert.deepEqual(now.gone, []);
  closeLast();
  now.pass(10);
  assert.deepEqual(now.gone, []);
  now.pass(1);
  assert.deepEqual([now.gone, now.ended], [['kitchen'], 0]);
});

test('one that is connected and does not answer any more is gone, and its connection is ended', t => {
  const now = presenceOf(t);
  const close = now.connect('phone');
  now.connect('kitchen');
  now.pass(28, 'kitchen');
  assert.deepEqual(['phone', 'kitchen'].map(now.presence.isAnswering), [false, true]);
  now.pass(3, 'kitchen');
  close();
  assert.deepEqual([now.gone, now.ended], [['phone'], 1]);
  now.pass(60, 'kitchen');
  assert.deepEqual(now.gone, ['phone'], 'once is enough');
});

test('whoever says goodbye is gone at once, and may come back', t => {
  const now = presenceOf(t);
  const close = now.connect('phone');
  now.presence.leave('phone');
  assert.deepEqual([now.gone, now.ended], [['phone'], 0], 'the connection may still be of use for something else');
  close();
  now.presence.leave('phone');
  now.pass(20);
  assert.deepEqual(now.gone, ['phone']);
  now.connect('phone');
  now.pass(20, 'phone');
  assert.deepEqual(now.gone, ['phone']);
});

test('one that only says something now and then is there as well, and there is a limit to them', t => {
  const now = presenceOf(t);
  now.presence.hear('old');
  now.pass(40, 'old');
  assert.deepEqual(now.gone, []);
  now.pass(11);
  assert.deepEqual(now.gone, ['old']);
  assert.equal(now.presence.isAnswering('old'), false);
  for (let i = 0; i < 64; i++) now.presence.hear(`${i}`);
  assert.throws(() => now.presence.hear('one more'), { status: 429 });
  now.presence.hear('5');
});
