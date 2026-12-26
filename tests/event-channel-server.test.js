/* The server's end of the event channel (server/lib/event-channel.js), and its messages: one answer for each page, and
 * what becomes of it if the page is slow, or gone. The clock is made up, and so is the topic: a number. The other end:
 * event-channel.test.js; both over real connections: event-channel.real.js. Who is there: presence.test.js.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { openEventChannel, openTopic } from '../server/lib/event-channel.js';
import { KINDS, jsonBytes, jsonIn, messageOf, openMessages } from '../shared/event-messages.js';

test('messages are read as they were written, however they are cut up', () => {
  const sent = [
    { kind: KINDS.alive, made_s: 1.5 },
    { kind: KINDS.picture, made_s: 2.25, bytes: Uint8Array.of(1, 2, 3, 4, 5, 6) },
    { kind: KINDS.sound, made_s: 3, bytes: jsonBytes([{ id: 'one', bands: [1, 2] }]) },
  ];
  const bytes = Buffer.concat(sent.map(messageOf));
  for (const size of [1, 7, 16, 23, bytes.length]) {
    const messagesIn = openMessages();
    const read = [];
    for (let at = 0; at < bytes.length; at += size) read.push(...messagesIn(bytes.subarray(at, at + size)));
    assert.deepEqual(read, [{ ...sent[0], bytes: new Uint8Array(0) }, sent[1], sent[2]]);
  }
  assert.deepEqual(jsonIn(openMessages()(bytes)[2].bytes), [{ id: 'one', bands: [1, 2] }]);
  assert.throws(() => openMessages()(Buffer.from('<!DOCTYPE html><html>')), /no messages/);
});

/** The server's side on a clock of its own, and pages that take a message only when they are told to. */
function server(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const now = { time: 100 };
  const clock = () => now.time;
  let newest = null;
  const pictures = openTopic({ newest: () => newest });
  const channel = openEventChannel({ clock });
  return {
    pictures,
    channel,
    show(value) {
      newest = messageOf({ kind: KINDS.picture, made_s: clock(), bytes: Uint8Array.of(value) });
      pictures.offer(newest);
    },
    pass(ms) {
      for (let i = 0; i < ms; i++) {
        now.time += 0.001;
        t.mock.timers.tick(1);
      }
    },
    /** `isQuick`: the network takes everything at once. */
    page({ isQuick = true, topics = [pictures], ...how } = {}) {
      const heard = [];
      const messagesIn = openMessages();
      const taken = [];
      const res = Object.assign(new EventEmitter(), {
        write(message, done) {
          heard.push(...messagesIn(message));
          if (isQuick) queueMicrotask(done);
          else taken.push(done);
        },
        end: () => res.emit('close'),
        destroy: () => res.emit('close'),
      });
      channel.watch({ topics, ...how }).begin(res);
      return { heard, res, take: () => taken.shift()?.(), pictures: () => heard.filter(({ kind }) => kind === KINDS.picture).map(({ bytes }) => bytes[0]) };
    },
  };
}

test('a page gets the newest message at once, and never too many', async t => {
  const { pictures, show, pass, page } = server(t);
  show(1);
  assert.equal(pictures.count(), 0);
  const first = page();
  await null;
  await null;
  assert.deepEqual(first.heard.map(({ kind }) => kind), [KINDS.alive, KINDS.picture]);
  assert.deepEqual(first.pictures(), [1]);
  const slow = page({ fps: 5 });
  for (let i = 2; i < 102; i++) {
    pass(10);
    show(i);
    await null;
    await null;
  }
  // A second has gone by.
  assert.ok(first.pictures().length >= 29 && first.pictures().length <= 33, `${first.pictures().length}`);
  assert.ok(slow.pictures().length >= 5 && slow.pictures().length <= 7, `${slow.pictures().length}`);
  assert.ok(first.pictures().every((value, i, all) => !i || value > all[i - 1]));
});

test('of what a slow page cannot take the newest of each topic is kept, and none pushes another one aside', t => {
  const { pictures, show, pass, page } = server(t);
  const sound = openTopic({ newest: () => null });
  const one = page({ isQuick: false, topics: [pictures, sound] });
  for (let i = 1; i <= 50; i++) {
    pass(20);
    show(i);
    sound.offer(messageOf({ kind: KINDS.sound, made_s: 0, bytes: Uint8Array.of(i) }));
  }
  assert.deepEqual(one.heard.map(({ kind }) => kind), [KINDS.alive]);
  one.take();
  assert.deepEqual(one.heard.slice(1).map(({ kind, bytes }) => [kind, bytes[0]]), [[KINDS.picture, 50], [KINDS.sound, 50]]);
  one.take();
  pictures.offer(messageOf({ kind: KINDS.end, made_s: 0 }));
  sound.offer(messageOf({ kind: KINDS.sound, made_s: 0, bytes: Uint8Array.of(51) }));
  pass(40);
  one.take();
  assert.deepEqual(one.heard.slice(3).map(({ kind }) => kind), [KINDS.end, KINDS.sound]);
});

test('an answer ends within a minute, for nobody knows whether the page is still there', async t => {
  for (const isQuick of [true, false]) {
    const { pictures, channel, show, pass, page } = server(t);
    page({ isQuick });
    show(1);
    pass(50000);
    assert.equal(pictures.count(), 1);
    pass(10000);
    assert.deepEqual([pictures.count(), channel.count()], [0, 0]);
    t.mock.timers.reset();
  }
});

test('when all answers are ended, as for a restore of settings, nothing that waited comes after the end', t => {
  const { channel, show, pass, page } = server(t);
  const slow = page({ isQuick: false });
  show(1);
  channel.closeAll();
  slow.take();                         // only now the network has taken the first piece
  pass(5000);
  assert.deepEqual(slow.heard.map(({ kind }) => kind), [KINDS.alive]);
  assert.equal(channel.count(), 0);
});

test('one by one is possible, and there is a limit to the pages', t => {
  const { pictures, channel, show, pass, page } = server(t);
  const kindsNow = () => openMessages()(channel.watch({ topics: [pictures], isOne: true })).map(({ kind }) => kind);
  assert.deepEqual(kindsNow(), [KINDS.alive]);
  show(5);
  assert.deepEqual(kindsNow(), [KINDS.alive, KINDS.picture]);
  // It counts until it should have asked again: something is made for it.
  pass(4000);
  kindsNow();
  pass(4000);
  assert.equal(pictures.count(), 1);
  pass(1001);
  assert.equal(pictures.count(), 0);
  for (let i = 0; i < 32; i++) page();
  assert.throws(() => page(), { status: 429 });
  channel.closeAll();
  assert.equal(pictures.count(), 0);
});
