/* Pictures from other light programs: which packets count, and who is seen when.
 * With a clock of its own and nothing on the network; with real packets and lights:
 * external-pictures.real.js.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { packetOf } from './help/ddp-sender.js';
import { openExternalPictures as openPlayerSide } from '../player/string/external-pictures.js';
import { listenAt, readPacket } from '../server/inputs/ddp.js';
import { isFromHome } from '../shared/node/home-addresses.js';
import { openExternalPictures } from '../server/inputs/external-pictures.js';
import { flashWatcher } from '../effects/engine/flashing.js';

test('a packet is read as the specification says, and everything else is nothing', () => {
  const read = (...given) => {
    const packet = readPacket(packetOf(...given));
    return packet && { ...packet, data: [...packet.data] };
  };
  assert.deepEqual(read([1, 2, 3], { offset: 70000 }), { push: false, offset: 70000, data: [1, 2, 3] });
  assert.deepEqual(read([1, 2, 3], { push: true, time: 5 }), { push: true, offset: 0, data: [1, 2, 3] });
  assert.deepEqual(read([], { push: true, type: 0x80 }), { push: true, offset: 0, data: [] }, 'a push alone');
  for (const type of [0, 1, 0x0b]) assert.ok(read([1, 2, 3], { type }), `colours of the kind ${type}`);
  for (const id of [1, 2, 249 - 4, 255]) assert.ok(read([1], { id }), `for ${id}`);
  assert.deepEqual(read([1, 2, 3, 4], { length: 3 }).data, [1, 2, 3], 'more came than was said');
  const wrong = {
    'less than it says': { length: 9 },
    'another version': { flags: 0x80 },
    'a question': { flags: 0x42 },
    'an answer': { flags: 0x44 },
    'from a memory card': { flags: 0x48 },
    'colours with white': { type: 0x1b },
    'settings': { id: 250 },
    'the state': { id: 251 },
    'for nobody': { id: 0 },
  };
  for (const [what, options] of Object.entries(wrong)) assert.equal(read([1, 2, 3], options), null, what);
  assert.equal(readPacket(Buffer.from('hello')), null);
  assert.equal(readPacket(Buffer.alloc(0)), null);
  assert.equal(readPacket(packetOf([], { time: 1 }).subarray(0, 12)), null, 'cut off in the header');
});

test('only computers at home are heard, and nobody listens to a flood', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  // Put together here, so that nobody takes them for somebody's.
  for (const network of ['127.0', '10.1', '172.16', '172.31', '192.168', '169.254']) assert.ok(isFromHome(`${network}.3.4`));
  for (const address of ['192.0.2.1', '8.8.8.8', '172.32.0.1', '::1', '']) assert.ok(!isFromHome(address), address);
  const sockets = [];
  const heard = [];
  const troubles = [];
  function create() {
    const socket = Object.assign(new EventEmitter(), { bind: (_, then) => then(), close: () => socket.removeAllListeners() });
    sockets.push(socket);
    return socket;
  }
  const port = listenAt(4048, { hear: packet => heard.push(packet), trouble: what => troubles.push(what), create });
  const good = packetOf([1, 2, 3], { push: true });
  const from = { address: '127.0.0.1', port: 9 };
  sockets[0].emit('message', good, { address: '192.0.2.1', port: 9 });
  assert.equal(heard.length, 0);
  sockets[0].emit('message', good, from);
  assert.equal(heard.length, 1);
  for (let i = 0; i < 5000; i++) sockets[0].emit('message', good, from);
  assert.ok(heard.length <= 3000);
  assert.deepEqual(troubles, [null, 'flood']);
  t.mock.timers.tick(5000);
  assert.equal(sockets.length, 2);
  sockets[1].emit('message', good, from);
  assert.deepEqual(troubles, [null, 'flood', null]);
  sockets[1].emit('error', Object.assign(new Error('taken'), { code: 'EADDRINUSE' }));
  assert.equal(troubles.at(-1), 'port taken');
  port.close();
  t.mock.timers.tick(60000);
  assert.equal(sockets.length, 2);
});

test('a setting that cannot be kept is an error, and nobody listens at another port', t => {
  const now = tree(t);
  now.play(1);
  now.received.makeWay();
  now.keep = () => {
    throw new Error('full');
  };
  assert.throws(() => now.received.set({ port: 5000, resume: true }), /full/);
  assert.throws(() => now.received.set({ on: false }), /full/);
  const { on, port, why } = now.received.state();
  assert.deepEqual([on, port, now.port, why], [true, 4048, 4048, 'chosen']);
});

/** A tree with two strings of two LEDs, and what its players are told. The clock is that of the pretended timers. */
function tree(t, { mayFlash = true, isOn = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  // The pretended clock of Node 22.15 goes on with an interval that was cleared from within itself. A real one ends.
  const { clearInterval } = globalThis;
  t.mock.method(globalThis, 'clearInterval', timer => {
    clearInterval(timer);
    if (timer) timer.interval = undefined;
  });
  let time = 1000;
  let changed = () => {};
  const points = [[0, 0, 0], [0, 1, 1]];
  const now = { id: 'rings', isTrying: false, isCovered: false, mayFlash, told: [], kept: { on: isOn }, port: null };
  now.keep = kept => Object.assign(now, { kept });
  const received = openExternalPictures({
    kept: { read: () => now.kept, write: kept => now.keep(kept) },
    usualPort: 4048,
    show: { get: () => ({ id: now.id }), onChange: tell => (changed = tell) },
    layout: () => ({ strings: [{ points }, { points }] }),
    isPlayed: () => true,
    showPictures: ({ parts }) => now.told.push(parts.map(({ rgb }) => [...Buffer.from(rgb, 'base64')])),
    endPictures: end => now.told.push(end),
    mayFlash: () => now.mayFlash,
    isMeasuring: id => id === 'scan',
    isTrying: () => now.isTrying,
    isCovered: () => now.isCovered,
    clock: () => time,
    listen(port, { hear }) {
      Object.assign(now, { hear, port });
      return { close: () => Object.assign(now, { port: null }) };
    },
  });
  t.after(() => received.close());
  received.follow();
  return Object.assign(now, {
    received,
    wait(seconds) {
      for (let ms = 0; ms < seconds * 1000; ms += 10) {
        time += 0.01;
        t.mock.timers.tick(10);
      }
    },
    /** Somebody or something puts on another show. */
    show(id) {
      now.id = id;
      changed();
    },
    send(colours, options = {}, from = { address: '192.0.2.5', port: 7 }) {
      now.hear(readPacket(packetOf(colours, { push: true, ...options })), from);
    },
    /** For so long a picture every 40 ms. */
    play(seconds, colour = () => 100) {
      for (let n = 0; n < seconds * 25; n++) {
        now.send(Array(12).fill(colour(n)));
        now.wait(0.04);
      }
    },
    pictures: () => now.told.filter(Array.isArray),
    ends: () => now.told.filter(one => !Array.isArray(one)),
  });
}
const grey = v => Array(6).fill(v);

test('a picture goes to its strings, string after string, however it is cut up', t => {
  const now = tree(t);
  now.send([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(now.told, [[[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]]]);
  now.wait(0.05);
  // Out of order, and nothing is seen before the push.
  now.send([70, 80], { offset: 6, push: false });
  now.send([40], { offset: 3, push: false });
  assert.equal(now.told.length, 1);
  now.send([], {});
  assert.deepEqual(now.told[1], [[1, 2, 3, 40, 5, 6], [70, 80, 9, 10, 11, 12]], 'what was not sent stays as it was');
  now.wait(0.05);
  now.send(Array(30).fill(9), { offset: 9 });
  assert.deepEqual(now.told[2][1], [70, 80, 9, 9, 9, 9], 'more LEDs than ours are left out');
  assert.deepEqual(now.received.state().sent, { first: 0, leds: 13 });
  now.wait(0.05);
  now.send([1, 2, 3], { offset: 4e9 });
  assert.equal(now.told.length, 4, 'far away, and no harm done');
});

test('fewer LEDs than ours: the others stay dark, and the page is told', t => {
  const now = tree(t);
  now.send([1, 2, 3], { offset: 3 });
  assert.deepEqual(now.told[0], [[0, 0, 0, 1, 2, 3], grey(0)]);
  const { sent, leds, from, shown, why } = now.received.state();
  assert.deepEqual([sent, leds, from, shown, why], [{ first: 1, leds: 2 }, 4, '192.0.2.5', true, null]);
});

test('a program may be too fast, but the last picture is never lost', t => {
  const now = tree(t);
  for (let n = 0; n < 100; n++) {
    now.send(Array(12).fill(n));
    now.wait(0.01);
  }
  now.wait(0.1);
  assert.ok(now.told.length >= 45 && now.told.length <= 85, `${now.told.length}`);
  assert.deepEqual(now.told.at(-1)[0], grey(99));
  // At a usual pace each one is passed on at once, also if they come unevenly.
  now.told.length = 0;
  for (let n = 0; n < 30; n++) {
    now.send(Array(12).fill(n));
    assert.equal(now.told.length, n + 1);
    now.wait(n % 2 ? 0.03 : 0.04);
  }
});

test('one program at a time, and after three seconds of silence the show comes back', t => {
  const now = tree(t);
  const other = { address: '192.0.2.6', port: 7 };
  now.play(1);
  now.send(Array(12).fill(5), {}, other);
  now.send(Array(12).fill(5), {}, { address: '192.0.2.5', port: 8 });
  now.wait(0.1);
  assert.ok(now.pictures().every(([one]) => one[0] === 100));
  // The push of xLights comes from another port than its colours, and from there it counts.
  now.send(Array(12).fill(60), { push: false });
  now.send([], {}, { address: '192.0.2.5', port: 9 });
  assert.deepEqual(now.told.at(-1)[0], grey(60));
  now.wait(2.5);
  assert.deepEqual(now.ends(), []);
  now.wait(1);
  assert.deepEqual(now.ends(), [{ rest_s: 0, fade_s: 1.5 }]);
  assert.equal(now.received.state().from, null);
  // The next one may only begin when nothing is left of the one before.
  now.told.length = 0;
  now.send(Array(12).fill(5), {}, other);
  assert.equal(now.told.length, 0);
  now.wait(1.5);
  now.send(Array(12).fill(5), {}, other);
  assert.equal(now.told.length, 1);
});

test('a chosen show wins until the program pauses, or somebody lets it play again', t => {
  const now = tree(t);
  now.play(0.5);
  now.received.makeWay();
  assert.equal(now.ends().length, 1);
  now.told.length = 0;
  now.play(5);
  assert.deepEqual([now.told.length, now.received.state().why, now.received.state().shown], [0, 'chosen', false]);
  now.received.set({ resume: true });
  now.play(0.5);
  assert.ok(now.pictures().length > 5);
  now.received.makeWay();
  now.wait(4);
  now.told.length = 0;
  now.play(0.5);
  assert.ok(now.pictures().length > 5, 'it began anew');
});

test('off means off, and a pattern or code on trial is not covered', t => {
  const now = tree(t);
  now.play(0.5);
  now.show(null);
  assert.equal(now.ends().length, 1, 'at once');
  now.told.length = 0;
  now.play(3);
  assert.deepEqual([now.told.length, now.received.state().why], [0, 'lights']);
  now.show('rings');
  now.play(0.5);
  assert.ok(now.pictures().length > 5, 'with the lights on it is there again');
  now.show('scan');
  assert.equal(now.received.state().why, 'measuring');
  now.show('rings');
  now.play(2);
  // A picture that stands still, so no other one brings the news.
  now.isTrying = true;
  now.wait(0.6);
  assert.deepEqual([now.received.state().shown, now.received.state().why], [false, 'code']);
});

test('what is there for a moment covers it, and afterwards it is back by itself', t => {
  const now = tree(t);
  now.play(0.5);
  now.isCovered = true;
  now.show('rings');
  assert.deepEqual(now.ends(), [{ rest_s: 0, fade_s: 1.5 }], 'at once');
  now.told.length = 0;
  now.play(5);
  assert.deepEqual([now.told.length, now.received.state().why, now.received.state().shown], [0, 'moment', false]);
  now.isCovered = false;
  now.show('rings');
  now.play(0.5);
  assert.ok(now.pictures().length > 5, 'nobody has to let it play again');
});

test('when nothing may flash, a third flash is never passed on', t => {
  const now = tree(t, { mayFlash: false });
  // Too little for a sudden rise of the whole tree, but enough for a flash.
  now.play(1, () => 20);
  now.play(2, n => (n % 6 < 3 ? 60 : 20));
  const values = now.pictures().map(([one]) => one[0]);
  const falls = values.filter((v, i) => i && v === 20 && values[i - 1] === 60).length;
  assert.ok(falls < 3, `${falls}`);
  assert.equal(now.received.state().why, 'flashing');
  assert.equal(now.ends()[0].rest_s, 0.8, 'the end is not one more');
  // It goes on flashing, and stays away; a pause, and it may try again.
  now.told.length = 0;
  now.play(3, n => (n % 6 < 3 ? 60 : 20));
  assert.equal(now.told.length, 0);
  now.wait(4);
  now.play(1, () => 20);
  assert.ok(now.told.length > 10);
});

test('a slow program may not flash either, and a sudden rise of the whole tree counts', t => {
  const now = tree(t, { mayFlash: false });
  for (let n = 0; n < 10; n++) {
    now.send(Array(12).fill(n < 5 ? 0 : 255));
    now.wait(0.5);
  }
  assert.equal(now.received.state().why, 'flashing');
  assert.ok(now.pictures().every(([one]) => one[0] === 0));
});

test('forbidden in the middle of it, flashing ends at once; what does not flash goes on', t => {
  const now = tree(t);
  now.play(2, () => 90);
  now.mayFlash = false;
  now.received.calm();
  assert.equal(now.received.state().shown, true);
  now.mayFlash = true;
  now.play(2, n => (n % 6 < 3 ? 250 : 20));
  assert.equal(now.received.state().shown, true, 'as long as it may');
  now.mayFlash = false;
  now.received.calm();
  assert.equal(now.received.state().why, 'flashing');
});

test('off until somebody switches it on, and on another port when that is said', t => {
  const now = tree(t, { isOn: false });
  assert.equal(now.port, null);
  now.received.set({ on: true });
  assert.equal(now.port, 4048);
  assert.deepEqual(now.kept, { on: true, port: 4048 });
  now.play(0.5);
  now.received.set({ port: 5000 });
  assert.equal(now.port, 5000);
  assert.equal(now.ends().length, 1);
  now.received.set({ on: false });
  assert.equal(now.port, null);
});

test('in the player the newest picture counts, and only the ways there and back are soft', async () => {
  const received = openPlayerSide();
  const under = [[10, 10, 10]];
  const add = (v, t) => received.add({ rgb: Buffer.alloc(3, v).toString('base64') }, t);
  const red = t => received.over(under, t)[0][0];
  assert.equal(received.over(under, 1), under);
  received.end({ rest_s: 0, fade_s: 1 }, 1);
  assert.equal(received.on, false);
  add(210, 2);
  assert.deepEqual([red(2), red(2.75), red(3.5)], [10, 110, 210]);
  assert.ok(received.covers(3.5));
  add(50, 4);
  assert.equal(red(4), 50, 'at once');
  received.end({ rest_s: 0.8, fade_s: 1 }, 5);
  assert.deepEqual([red(5.7), red(6.3), red(6.9)], [50, 30, 10]);
  assert.equal(received.on, false);
  // Whoever waits gets the next one as soon as it is there.
  const began = performance.now();
  const waiting = received.next(2000);
  setTimeout(add, 20, 1, 7);
  await waiting;
  assert.ok(performance.now() - began < 1000);
  await received.next(2000);
  assert.ok(performance.now() - began < 1000, 'one that nobody has seen yet is there already');
});

test('the flashing rule does not mind how many pictures there are in a second', () => {
  const place = height => ({ height, angle: 0 });
  /** The score of the whole tree getting brighter from `from` to `to` in so many frames, seen `step` frames apart. */
  function score(frames, step, [from, to] = [0, 100]) {
    const watch = flashWatcher([[place(0), place(1)]]);
    let most = 0;
    for (let f = 0; f <= 60 + frames; f += step) {
      const v = from + (to - from) * Math.min(1, Math.max(0, (f - 30) / frames));
      most = Math.max(most, watch([[[v, v, v], [v, v, v]]], f).score);
    }
    return most;
  }
  for (const step of [0.5, 1, 2]) {
    assert.ok(score(4, step) >= 1, `sudden, seen every ${step} frames`);
    assert.ok(score(30, step) < 1, `slow, seen every ${step} frames`);
  }
  assert.ok(score(1, 15) >= 1, 'the picture before stood for half a second');
});
