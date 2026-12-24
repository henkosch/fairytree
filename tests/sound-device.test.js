/* The tree follows a microphone device: what its packets say, what is made of them, and
 * whom the tree follows, that or a page. With made-up clocks and nothing on the network; with
 * real packets and strings: sound-device.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { RATE, ballad, noise, rain, rumble, samplesOf, silence, song, speech } from '../tools/lib/made-up-song.js';
import { openMicrophoneDevices, readSound } from '../server/inputs/microphone-devices.js';
import { schemaValidator } from '../server/api/schema-validation.js';
import { requests } from '../server/api/schemas/index.js';
import { openTreeSound } from '../server/inputs/tree-sound.js';
import { openPageEar } from '../effects/engine/hearing/page-ear.js';
import { openDeviceEar } from '../effects/engine/hearing/device-ear.js';
import { openOurs, openWled, packetOf } from './help/pretended-device.js';

/** Whether a page may send these (server/api/schemas/music.js). */
const arePieces = schemaValidator({ schema: requests['POST /api/sound'].body.properties.pieces, httpPart: 'body' });
const BANDS = Array.from({ length: 16 }, (_, i) => 10 * i);

test('a packet of WLED is read as its source says, and everything else is nothing', () => {
  const packet = packetOf({ bands: BANDS, isPeak: true });
  assert.equal(packet.length, 44);
  assert.deepEqual(readSound(packet), { bands: Uint8Array.from(BANDS), isOurs: false, name: null, count: 0 });
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true, count: 300 })).count, 44);
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true })).isOurs, true);
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true, name: '0a1b2c' })).name, '0a1b2c');
  // At first ours had the strongest pitch there, and WLED still has.
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true, magnitude: 812.5, pitch: 1031.25 })).name, null);
  assert.equal(readSound(packetOf({ bands: BANDS, name: '0a1b2c' })).name, null);
  const old = Buffer.from(packet);
  old.write('00001', 0);
  for (const wrong of [old, packet.subarray(0, 43), Buffer.concat([packet, packet]), Buffer.alloc(44), Buffer.alloc(0)]) {
    assert.equal(readSound(wrong), null);
  }
});

/** What the ear makes of a sound that a device hears: the moments of the beats, and the loudness on average. */
function heardBy(open, sound, seconds = 20) {
  const device = open(sound);
  const ear = openDeviceEar({ isOurs: open === openOurs });
  const beats = [];
  let level = 0;
  let looks = 0;
  for (let time = device.step_s; time < seconds; time += device.step_s) {
    if (ear.hear(device.next().subarray(18, 34), time)) beats.push(time);
    if (time < 8) continue;
    looks++;
    level += ear.now(time).level;
  }
  return { beats, level: level / looks, still_s: ear.still_s };
}
const beatsIn = (bpm, from, to) =>
  Array.from({ length: Math.ceil((to * bpm) / 60) }, (_, i) => i)
    .filter(i => (i * 60) / bpm > from && Math.floor(i / 4) % 8 !== 7)
    .map(i => (i * 60) / bpm);

test('the beats of a song are found in what a device says, of our kind and of WLED', () => {
  for (const [open, bpm, least] of [[openOurs, 120, 0.95], [openOurs, 174, 0.8], [openWled, 120, 0.9]]) {
    const { beats, level, still_s } = heardBy(open, song({ bpm }));
    const strokes = beatsIn(bpm, 2, 19.9);
    const found = strokes.filter(at => beats.some(beat => beat > at - 0.01 && beat < at + 0.07)).length;
    assert.ok(found >= least * strokes.length, `${open.name}, ${bpm}: ${found} of ${strokes.length}`);
    assert.ok(level > 0.2 && level < 0.8, `${level}`);
    assert.ok(still_s < 1);
  }
  const slow = heardBy(openOurs, ballad({ bpm: 70, loud: 0.05 }));
  assert.ok(slow.beats.length > 15, `${slow.beats.length}`);
});

test('silence, a fan, a cooker hood and rain are no music for a device either', () => {
  for (const open of [openOurs, openWled]) {
    for (const sound of [silence(), noise({ loud: 0.03 }), rumble(), rain()]) {
      const { beats, still_s } = heardBy(open, sound, 40);
      assert.ok(still_s > 1, 'nothing stands out');
      assert.ok(beats.filter(at => at > 10).length <= 5);
    }
  }
});

test('in silence an effect gets something soft to go on with, and every sound takes its place at once', () => {
  const ear = openDeviceEar({ isOurs: true });
  const quiet = openOurs(silence());
  let time = 0;
  const pass = (device, seconds, each) => {
    for (const end = time + seconds; time < end; time += device.step_s) {
      ear.hear(device.next().subarray(18, 34), time);
      each?.(ear.now(time));
    }
  };
  pass(quiet, 5);
  let strokes = 0;
  pass(quiet, 20, ({ level, pitches, beats }) => {
    assert.ok(level > 0.08 && level < 0.35 && Math.max(...pitches) < 0.35);
    strokes = Math.max(strokes, beats.at(-1)?.number ?? 0);
  });
  assert.ok(strokes > 8);
  assert.ok(ear.still_s > 20, 'but it knows that nothing was heard');
  for (const sound of [speech(), song({ bpm: 120 }), song({ bpm: 120, loud: 0.05 })]) {
    let loudest = 0;
    pass(openOurs(sound), 3, ({ level }) => (loudest = Math.max(loudest, level)));
    assert.ok(loudest > 0.7, `${loudest}`);
    pass(quiet, 5);
  }
});

test('lost and late packets do no harm, and when none comes it is silent', () => {
  const device = openOurs(song({ bpm: 120 }));
  const ear = openDeviceEar({ isOurs: true });
  const beats = [];
  let time = 0;
  for (let number = 0; number < 1000; number++) {
    time += device.step_s;
    const bands = device.next().subarray(18, 34);
    // One in twenty is lost; every fortieth and the four after it come together.
    if (number % 20 === 7) continue;
    const at = number % 40 < 5 ? time + (5 - (number % 40)) * device.step_s : time;
    if (ear.hear(bands, at)) beats.push(at);
    const { level, flow } = ear.now(at);
    assert.ok(level >= 0 && level <= 1 && Number.isFinite(flow));
  }
  const strokes = beatsIn(120, 2, 19.8);
  const found = strokes.filter(stroke => beats.some(beat => beat > stroke - 0.01 && beat < stroke + 0.13)).length;
  assert.ok(found > 0.75 * strokes.length, `${found} of ${strokes.length}`);
  assert.ok(ear.now(time).swell > 0.2);
  const after = ear.now(time + 30);
  assert.ok(ear.loudness < 0.01 && ear.still_s > 20);
  assert.ok(after.level > 0.05 && after.level < 0.35, 'the effect goes on softly');
});

test('after a day without a packet it goes on at once, and still knows the room', () => {
  const device = openOurs(song({ bpm: 120 }));
  const ear = openDeviceEar({ isOurs: true });
  const DAY_S = 24 * 3600;
  let time = 0;
  const listen = seconds => {
    for (const end = time + seconds; time < end; time += device.step_s) ear.hear(device.next().subarray(18, 34), time);
  };
  listen(10);
  const { flow } = ear.piece;
  const began = performance.now();
  time += DAY_S;
  const quiet = ear.now(time);
  listen(0.1);
  assert.ok(performance.now() - began < 300, `${performance.now() - began} ms`);
  assert.ok(quiet.level < 0.35 && ear.piece.at > DAY_S, 'its clock has gone on');
  assert.ok(ear.piece.flow >= flow && ear.piece.flow < flow + 5, 'and nothing was carried on meanwhile');
  let loudest = 0;
  for (let i = 0; i < 40; i++) {
    listen(0.05);
    loudest = Math.max(loudest, ear.piece.level);
  }
  assert.ok(loudest > 0.6);
});

test('one port for the home, open while somebody listens, and one device at a time', () => {
  const now = { time: 100, open: 0, closed: 0, hear: null };
  const port = openMicrophoneDevices({
    clock: () => now.time,
    listen(number, { hear }) {
      now.open++;
      now.hear = hear;
      return { close: () => now.closed++ };
    },
  });
  const heard = [];
  const say = (count, address = '192.0.2.5') =>
    now.hear(readSound(packetOf({ bands: BANDS, isOurs: true, count })), { address, port: 1 });
  const first = port.listen((sound, { address }) => heard.push([sound.count, address]));
  const second = port.listen(() => {});
  assert.equal(now.open, 1);
  for (const count of [254, 255, 255, 253, 0]) say(count);
  assert.deepEqual(heard.map(([count]) => count), [254, 255, 0], 'twice, by two networks, and one that was overtaken');
  say(1, '192.0.2.6');
  assert.equal(heard.length, 3, 'another one has to wait');
  now.time += 4;
  say(1, '192.0.2.6');
  assert.equal(heard.at(-1)[1], '192.0.2.6');
  first();
  assert.equal(now.closed, 0);
  second();
  assert.equal(now.closed, 1);
});

test('several devices are kept apart: each tree hears the one it wants, or whichever spoke first', () => {
  const now = { time: 100, hear: null };
  const port = openMicrophoneDevices({
    clock: () => now.time,
    listen(_, { hear }) {
      now.hear = hear;
      return { close() {} };
    },
  });
  const say = (address, { count = 0, ...how } = {}) =>
    now.hear(readSound(packetOf({ bands: BANDS, count, ...how })), { address, port: 1 });
  const heard = { any: [], kitchen: [] };
  let wanted = '0a1b2c';
  port.listen((_, { id }) => heard.any.push(id));
  port.listen((_, { id }) => heard.kitchen.push(id), () => wanted);
  say('192.0.2.7');
  say('192.0.2.5', { isOurs: true, name: '0a1b2c', count: 1 });
  assert.deepEqual(heard, { any: ['192.0.2.7'], kitchen: ['0a1b2c'] });
  assert.deepEqual(port.devices(), [
    { id: '192.0.2.7', name: null, ours: false, address: '192.0.2.7', speaks: true },
    { id: '0a1b2c', name: '0a1b2c', ours: true, address: '192.0.2.5', speaks: true },
  ]);
  // It has another address after a restart, and is the same all the same.
  now.time += 4;
  say('192.0.2.9', { isOurs: true, name: '0a1b2c', count: 1 });
  assert.deepEqual(heard, { any: ['192.0.2.7', '0a1b2c'], kitchen: ['0a1b2c', '0a1b2c'] });
  assert.deepEqual(port.devices().map(({ address, speaks }) => [address, speaks]), [['192.0.2.7', false], ['192.0.2.9', true]]);
  // The one that is wanted is silent: no other one takes its place.
  wanted = '192.0.2.44';
  say('192.0.2.9', { isOurs: true, name: '0a1b2c', count: 2 });
  assert.equal(heard.kitchen.length, 2);
  // WLED is gone, and another device got its address, or it says its name at once: then it is the same.
  for (const [address, name] of [['192.0.2.7', '4d5e6f'], ['192.0.2.8', '7a8b9c']]) {
    if (name === '7a8b9c') say(address);
    say(address, { isOurs: true, name });
    now.time += 3.5;
    say(address, { isOurs: true, name, count: 1 });
  }
  assert.deepEqual(port.devices().map(({ id }) => id), ['0a1b2c', '4d5e6f', '7a8b9c']);
  now.time += 700;
  assert.deepEqual(port.devices(), []);
});

test('no more than eight, and none of them can shout the others down', () => {
  const now = { time: 100, hear: null };
  const port = openMicrophoneDevices({
    clock: () => now.time,
    listen(_, { hear }) {
      now.hear = hear;
      return { close() {} };
    },
  });
  const heard = [];
  port.listen((_, { id }) => heard.push(id));
  const say = (number, count) => now.hear(readSound(packetOf({ bands: BANDS, count })), { address: `192.0.2.${number}`, port: 1 });
  for (let i = 0; i < 1000; i++) say(1, 0);
  assert.equal(heard.length, 200);
  now.time += 1;
  for (let number = 1; number <= 12; number++) say(number, 0);
  assert.equal(port.devices().length, 8);
  assert.equal(heard.length, 201);
  now.time += 4;
  say(12, 0);
  assert.equal(port.devices().length, 8);
  assert.ok(port.devices().some(({ id }) => id === '192.0.2.12'), 'one that is silent makes room');
});

// ------------------------------------------------------------------- whom the tree follows
/** What a tree hears, on a clock of its own. */
function tree(t, { kept = {} } = {}) {
  const now = { time: 1000, toSound: true, told: [], kept, hear: null };
  now.sound = openTreeSound({
    kept: { read: () => now.kept, write: settings => (now.kept = settings) },
    microphones: {
      trouble: () => null,
      devices: () => [],
      listen(tell) {
        now.hear = tell;
        return () => (now.hear = null);
      },
    },
    movesToSound: () => now.toSound,
    isPlayed: () => true,
    tell: pieces => now.told.push(pieces),
    clock: () => now.time,
  });
  now.sound.follow();
  const device = openOurs(song());
  const ear = openPageEar({ rate: RATE });
  /** For so long the device, the page or both hear the song; the page's clock is another one. */
  now.pass = (seconds, { byDevice = false, byPage = false } = {}) => {
    const answers = [];
    for (let i = 0; i < seconds * 50; i++) {
      now.time += 0.02;
      if (byDevice) now.hear?.(readSound(device.next()), { id: '0a1b2c', address: '192.0.2.5' });
      if (!byPage) continue;
      ear.hear(samplesOf(song(), 0.02, ear.time));
      answers.push(now.sound.hearPage({ listener: byPage, made_s: ear.time, pieces: [ear.piece] }));
    }
    return answers;
  };
  now.pieces = () => now.told.filter(Boolean).flat();
  return now;
}

test('while the effect does not move to sound nobody listens, and what is kept may be nonsense', t => {
  const now = tree(t, { kept: { device: 'nonsense', sensitivity: 'much' } });
  const { device, sensitivity, by } = now.sound.state();
  assert.deepEqual([device, sensitivity, by], [null, 0, null]);
  now.toSound = false;
  now.sound.follow();
  assert.equal(now.hear, null);
  assert.deepEqual(now.pass(0.1, { byPage: 'phone' }), Array(5).fill(null));
  assert.deepEqual(now.pieces(), []);
  now.toSound = true;
  now.sound.follow();
  now.sound.set({ device: '0a1b2c' });
  assert.deepEqual(now.kept, { device: '0a1b2c', sensitivity: 0 });
});

test('first the device somebody chose, then a page, then whichever device there is', t => {
  const now = tree(t);
  const by = () => now.sound.state().by;
  now.pass(1, { byDevice: true });
  assert.equal(by(), 'device');
  // None was chosen, so whoever listens with a phone is followed.
  assert.equal(now.pass(1, { byDevice: true, byPage: 'phone' }).at(-1), 'page');
  assert.equal(by(), 'page');
  assert.equal(now.pass(0.1, { byPage: 'another' }).at(-1), 'other page');
  now.sound.set({ device: '0a1b2c' });
  assert.equal(now.pass(1, { byDevice: true, byPage: 'phone' }).at(-1), 'device');
  assert.equal(by(), 'device');
  // It loses its power.
  assert.equal(now.pass(3, { byPage: 'phone' }).at(-1), 'page');
  now.pass(3);
  assert.equal(by(), null, 'and nobody is left');
});

test('whoever is heard, on whatever clock, it is one line that never goes back', t => {
  const now = tree(t);
  now.pass(4, { byDevice: true });
  now.pass(4, { byDevice: true, byPage: 'phone' });
  now.sound.endPage('phone');
  now.pass(4, { byDevice: true });
  const pieces = now.pieces();
  assert.ok(pieces.length > 540, `${pieces.length}`);
  assert.deepEqual(pieces.filter(piece => !arePieces([piece])), []);
  assert.ok(Math.abs(pieces.at(-1).at - now.time) < 0.03, 'on the clock of all');
  for (const [i, piece] of pieces.entries()) {
    const before = pieces[i - 1] ?? piece;
    assert.ok(i === 0 || piece.at > before.at);
    assert.ok(piece.flow >= before.flow && piece.flow < before.flow + 0.05, `${before.flow} ${piece.flow}`);
    assert.ok((piece.beat?.number ?? 0) - (before.beat?.number ?? 0) >= 0);
    assert.ok((piece.beat?.number ?? 0) - (before.beat?.number ?? 0) <= 1);
  }
});

test('what was overtaken on its way is left out', t => {
  const now = tree(t);
  const ear = openPageEar({ rate: RATE });
  const pieces = Array.from({ length: 30 }, () => {
    ear.hear(samplesOf(song(), 0.02, ear.time));
    return ear.piece;
  });
  const say = some => now.sound.hearPage({ listener: 'phone', made_s: some.at(-1).at, pieces: some });
  say(pieces.slice(0, 10));
  say(pieces.slice(20, 30));
  assert.equal(say(pieces.slice(10, 20)), 'page');
  assert.equal(now.pieces().length, 20);
});

test('when a page stops the tree hears of it, and another one may begin at once', t => {
  const now = tree(t);
  now.pass(1, { byPage: 'phone' });
  now.sound.endPage('somebody else');
  assert.notEqual(now.told.at(-1), null);
  now.sound.endPage('phone');
  assert.equal(now.told.at(-1), null);
  assert.equal(now.pass(0.02, { byPage: 'another' }).at(-1), 'page');
});

test('a setting that cannot be kept is an error, and nothing has changed', t => {
  const now = tree(t);
  Object.defineProperty(now, 'kept', {
    set() {
      throw new Error('full');
    },
  });
  assert.throws(() => now.sound.set({ sensitivity: 1 }), /full/);
  assert.equal(now.sound.state().sensitivity, 0);
});

test('what a page sends has to be pieces of sound, and nothing else', () => {
  const ear = openPageEar({ rate: RATE });
  ear.hear(samplesOf(song(), 2));
  const { piece } = ear;
  assert.ok(arePieces([piece]));
  assert.ok(arePieces([{ ...piece, beat: null }]));
  const wrong = [
    undefined, [], Array(65).fill(piece), [null], [{}], [{ ...piece, level: 2 }], [{ ...piece, bass: 'loud' }], [{ ...piece, at: null }],
    [{ ...piece, pitches: [1] }], [{ ...piece, pitches: Array(6).fill(NaN) }], [{ ...piece, beat: { number: 1.5, at: 1, strength: 1, high: 1 } }],
    [{ ...piece, beat: undefined }],
  ];
  for (const one of wrong) assert.equal(arePieces(one), false, JSON.stringify(one));
});
