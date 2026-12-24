/* What covers the show on the real tree, on its way to the 3D tree of the page: the
 * messages, the server's side, and when the page asks for them. With a made-up clock; through
 * a real server and a browser: tree-pictures.real.js.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { openMessageStreams, openTopic } from '../server/message-stream.js';
import { openPictureTopic } from '../server/picture-stream.js';
import { announcer } from '../web/app/data/announcer.js';
import { KINDS, messageOf, openMessages } from '../web/shared/messages.js';

test('messages are read as they were written, however they are cut up', () => {
  const sent = [
    { kind: KINDS.alive, made_s: 1.5 },
    { kind: KINDS.picture, made_s: 2.25, bytes: Uint8Array.of(1, 2, 3, 4, 5, 6) },
    { kind: KINDS.end, made_s: 3, rest_s: 0.5, fade_s: 1.5 },
  ];
  const bytes = Buffer.concat(sent.map(messageOf));
  for (const size of [1, 7, 16, 23, bytes.length]) {
    const messagesIn = openMessages();
    const read = [];
    for (let at = 0; at < bytes.length; at += size) read.push(...messagesIn(bytes.subarray(at, at + size)));
    assert.deepEqual(read, [{ ...sent[0], bytes: new Uint8Array(0) }, sent[1], sent[2]]);
  }
  assert.throws(() => openMessages()(Buffer.from('<!DOCTYPE html><html>')), /no messages/);
});

/** The server's side on a clock of its own, and pages that take a message only when they are told to. */
function server(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const now = { time: 100 };
  const clock = () => now.time;
  const pictures = openPictureTopic({ clock });
  const streams = openMessageStreams({ clock });
  return {
    pictures,
    streams,
    show: value => pictures.hear({ parts: [{ rgb: Buffer.of(value, 0, 0).toString('base64') }, { rgb: Buffer.of(0, value, 0).toString('base64') }] }),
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
      streams.watch({ topics, ...how }).begin(res);
      return { heard, res, take: () => taken.shift()?.(), pictures: () => heard.filter(({ kind }) => kind === KINDS.picture).map(({ bytes }) => bytes[0]) };
    },
  };
}

test('a page gets the newest picture at once, the string one after the other, and never too many', async t => {
  const { pictures, show, pass, page } = server(t);
  show(1);
  assert.equal(pictures.count(), 0);
  const first = page();
  await null;
  await null;
  assert.deepEqual(first.heard.map(({ kind }) => kind), [KINDS.alive, KINDS.picture]);
  assert.deepEqual([...first.heard[1].bytes], [1, 0, 0, 0, 1, 0]);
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

test('a page that comes when nothing covers the show hears so: it may still show the last picture of before', async t => {
  const { pictures, show, page } = server(t);
  const kinds = async one => {
    await null;
    await null;
    return one.heard.map(({ kind }) => kind);
  };
  assert.deepEqual(await kinds(page()), [KINDS.alive, KINDS.end]);
  show(1);
  pictures.hear({ end: { rest_s: 0, fade_s: 1 } });
  assert.deepEqual(await kinds(page()), [KINDS.alive, KINDS.end]);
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
  pictures.hear({ end: { rest_s: 0.5, fade_s: 2 } });
  sound.offer(messageOf({ kind: KINDS.sound, made_s: 0, bytes: Uint8Array.of(51) }));
  pass(40);
  one.take();
  assert.deepEqual(one.heard.slice(3).map(({ kind }) => kind), [KINDS.end, KINDS.sound]);
});

test('an answer ends within a minute, for nobody knows whether the page is still there', async t => {
  for (const isQuick of [true, false]) {
    const { pictures, streams, show, pass, page } = server(t);
    page({ isQuick });
    show(1);
    pass(50000);
    assert.equal(pictures.count(), 1);
    pass(10000);
    assert.deepEqual([pictures.count(), streams.count()], [0, 0]);
    t.mock.timers.reset();
  }
});

test('when all answers are ended, as for a restore of settings, nothing that waited comes after the end', t => {
  const { streams, show, pass, page } = server(t);
  const slow = page({ isQuick: false });
  show(1);
  streams.closeAll();
  slow.take();                         // only now the network has taken the first piece
  pass(5000);
  assert.deepEqual(slow.heard.map(({ kind }) => kind), [KINDS.alive]);
  assert.equal(streams.count(), 0);
});

test('one by one is possible, and there is a limit to the pages', t => {
  const { pictures, streams, show, page } = server(t);
  const kindsNow = () => openMessages()(streams.watch({ topics: [pictures], isOne: true })).map(({ kind }) => kind);
  assert.deepEqual(kindsNow(), [KINDS.alive, KINDS.end]);
  show(5);
  assert.deepEqual(kindsNow(), [KINDS.alive, KINDS.picture]);
  for (let i = 0; i < 32; i++) page();
  assert.throws(() => page(), { status: 429 });
  streams.closeAll();
  assert.equal(pictures.count(), 0);
});

/** The page around it, as far as it matters. */
async function pageAround() {
  const listeners = [];
  globalThis.document = { hidden: false, addEventListener: (_, tell) => listeners.push(tell) };
  const { openTreePictures } = await import('../web/app/shell/tree-pictures.js');
  const now = { seen: [], see: null, asked: 0, isStill: false, isInStep: true };
  const news = announcer();
  const states = announcer();
  const connection = {
    watchPictures(see) {
      now.asked++;
      now.see = see;
      return () => (now.see = null);
    },
  };
  const realTree = { connection, state: { music_device: { on: false } }, going: null, plays: () => true, listen: states.listen };
  const view = {
    isInSight: true,
    watchSight: tell => (now.sight = tell),
    cover: bytes => now.seen.push(bytes) > 0,
    uncover: how => now.seen.push(how),
  };
  const borrowing = { guest: null };
  const pictures = openTreePictures({
    view, realTree, news, borrowing, current: { isInStep: () => now.isInStep }, isStill: () => now.isStill,
  });
  return Object.assign(now, {
    news, view, borrowing, pictures,
    say(state) {
      realTree.state = { ...realTree.state, ...state };
      states.tell();
    },
    hide(isHidden) {
      globalThis.document.hidden = isHidden;
      for (const tell of listeners) tell();
    },
  });
}

test('the page asks only while there may be something to see, and somebody looks', async () => {
  const page = await pageAround();
  const isAsking = () => page.see !== null;
  assert.equal(isAsking(), false);
  for (const [on, off] of [
    [{ music_device: { on: true } }, { music_device: { on: false } }],
    [{ received: { shown: true } }, { received: { shown: false } }],
    [{ music: true }, { music: false }],
  ]) {
    page.say(on);
    assert.equal(isAsking(), true);
    page.say(off);
    assert.equal(isAsking(), false);
  }
  page.say({ music_device: { on: true } });
  const { asked } = page;
  page.say({});
  assert.equal(page.asked, asked, 'one question is enough');
  const changes = [
    [() => page.hide(true), () => page.hide(false)],
    [() => (page.view.isInSight = false), () => (page.view.isInSight = true)],
    [() => (page.isStill = true), () => (page.isStill = false)],
    [() => (page.isInStep = false), () => (page.isInStep = true)],
    [() => (page.borrowing.guest = {}), () => (page.borrowing.guest = null)],
  ];
  for (const [away, back] of changes) {
    away();
    page.pictures.follow();
    assert.equal(isAsking(), false);
    back();
    page.pictures.follow();
    assert.equal(isAsking(), true);
  }
});

test('they end as softly as on the lights, and what is chosen here is seen at once', async () => {
  const page = await pageAround();
  page.say({ music_device: { on: true } });
  const picture = { bytes: Uint8Array.of(1) };
  page.see(picture);
  page.see({ rest_s: 0.8, fade_s: 2 });
  page.see({ rest_s: 0, fade_s: 1.5 });
  assert.deepEqual(page.seen, [picture.bytes, { rest_s: 0.8, fade_s: 2 }]);
  page.see(picture);
  page.seen.length = 0;
  page.news.tell('chosen');
  page.see(picture); // it was on its way
  assert.deepEqual(page.seen, [{ rest_s: 0, fade_s: 1 }]);
});
