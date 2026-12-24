/* The tree follows a microphone device: what its packets say, what is made of them, and
 * when the tree shows it. With made-up clocks and nothing on the network; with real packets
 * and strings: sound-device.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ballad, noise, rain, rumble, silence, song, speech } from '../tools/lib/made-up-song.js';
import { openMusicMode } from '../server/music-mode.js';
import { openSoundPort, readSound } from '../server/sound-port.js';
import { findMusicEffect } from '../effects/music/index.js';
import { openValues } from '../effects/engine/hearing/values.js';
import { flashWatcher } from '../effects/engine/flashing.js';
import { placesOf } from '../effects/engine/draw.js';
import { openOurs, openWled, packetOf } from './help/pretended-device.js';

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
  const ear = openValues({ isOurs: open === openOurs });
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
  const ear = openValues({ isOurs: true });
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
  pass(quiet, 20, ({ level, bands, beats }) => {
    assert.ok(level > 0.08 && level < 0.35 && Math.max(...bands) < 0.35);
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

test('the bands say where in the sound something is', () => {
  const loudestBand = hz => {
    const ear = openValues({ isOurs: true });
    const device = openOurs(time => (time % 0.5 < 0.25 ? 0.3 * Math.sin(2 * Math.PI * hz * time) : 0));
    const sums = Array(8).fill(0);
    for (let time = 0; time < 6; time += device.step_s) {
      ear.hear(device.next().subarray(18, 34), time);
      ear.now(time).bands.forEach((loud, i) => (sums[i] += loud));
    }
    return sums.indexOf(Math.max(...sums));
  };
  const found = [80, 400, 1500, 6000].map(loudestBand);
  assert.deepEqual(found, [...found].sort((a, b) => a - b));
  assert.equal(new Set(found).size, 4, `${found}`);
});

test('lost and late packets do no harm, and when none comes it is silent', () => {
  const device = openOurs(song({ bpm: 120 }));
  const ear = openValues({ isOurs: true });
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

test('one port for the home, open while somebody listens, and one device at a time', () => {
  const now = { time: 100, open: 0, closed: 0, hear: null };
  const port = openSoundPort({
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
  const port = openSoundPort({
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
  const port = openSoundPort({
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

// ------------------------------------------------------------------- the mode
const POINTS = Array.from({ length: 30 }, (_, i) => [Math.cos(i), Math.sin(i), i / 10]);
const LAYOUT = { strings: [{ points: POINTS }, { points: POINTS.slice(0, 7) }] };
/** A tree that follows a device, on a clock of its own. */
function tree(t, { kept = { on: true }, mayFlash = true, openWay } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = { time: 1000, id: 'rings', else: null, mayFlash, told: [], kept, device: openOurs(silence()), listening: false };
  now.from = { id: '192.0.2.5', address: '192.0.2.5' };
  now.keep = settings => (now.kept = settings);
  let changed = () => {};
  let hear = null;
  now.mode = openMusicMode({
    kept: { read: () => now.kept, write: settings => now.keep(settings) },
    soundPort: {
      trouble: () => null,
      devices: () => [],
      listen(tell) {
        hear = tell;
        now.listening = true;
        return () => (now.listening = false);
      },
    },
    show: { get: () => ({ id: now.id, fade_s: 2 }), onChange: tell => (changed = tell) },
    layout: () => LAYOUT,
    supervisor: () => ({
      receive: parts => now.told.push({ at: now.time, picture: parts.map(({ rgb }) => [...Buffer.from(rgb, 'base64')]) }),
      endReceived: end => now.told.push({ at: now.time, end }),
    }),
    mayFlash: () => now.mayFlash,
    fps: () => 25,
    isMeasuring: id => id === 'scan',
    whoElse: () => now.else,
    clock: () => now.time,
    openWay,
  });
  now.mode.follow();
  t.after(() => now.mode.close());
  const pass = ms => {
    for (let i = 0; i < ms; i++) {
      now.time += 0.001;
      t.mock.timers.tick(1);
    }
  };
  return Object.assign(now, {
    /** The device hears this for so long; null: it is not there. A song goes on where it was if it is the same one. */
    hears(sound, seconds) {
      if (sound && sound !== now.sound) now.device = openOurs(sound);
      now.sound = sound;
      for (let i = 0; i < seconds * 50; i++) {
        if (sound && now.listening) hear(readSound(now.device.next()), now.from);
        pass(20);
      }
    },
    show(id) {
      now.id = id;
      changed();
    },
    pictures: () => now.told.filter(({ picture }) => picture),
    ends: () => now.told.filter(({ end }) => end).map(({ end }) => end),
  });
}

test('it is off until somebody switches it on, and what is kept may be nonsense', t => {
  const now = tree(t, { kept: { effect: 'gone', sensitivity: 'much' } });
  assert.equal(now.listening, false);
  const { on, effect, sensitivity } = now.mode.state();
  assert.deepEqual([on, effect, sensitivity], [false, findMusicEffect('gone').id, 0]);
  now.mode.set({ on: true, effect: 'whirl' });
  assert.deepEqual(now.kept, { on: true, effect: 'whirl', sensitivity: 0, device: null });
  assert.equal(now.listening, true);
});

test('it has the tree as long as the device speaks, whatever is to be heard', t => {
  const now = tree(t);
  now.hears(silence(), 1);
  assert.deepEqual([now.mode.state().shown, now.mode.state().hears, now.mode.state().from], [true, false, '192.0.2.5']);
  assert.deepEqual(now.pictures()[0].picture.map(string => string.length), [90, 21]);
  for (const sound of [silence(), speech(), song(), ballad(), silence()]) {
    now.told.length = 0;
    now.hears(sound, 20);
    assert.equal(now.mode.state().shown, true);
    assert.deepEqual(now.ends(), []);
    const count = now.pictures().length;
    assert.ok(count > 480 && count < 640, `${count} at 25 a second`);
  }
  // The device loses its power: then there is nothing to follow.
  now.hears(null, 4);
  assert.deepEqual([now.mode.state().shown, now.mode.state().from], [false, null]);
  assert.deepEqual(now.ends(), [{ rest_s: 0, fade_s: 1.5 }]);
  now.hears(silence(), 4);
  assert.equal(now.mode.state().shown, true);
});

test('whoever chooses an effect switches it off; dark lights, a scan and others only interrupt it', t => {
  const now = tree(t);
  now.hears(song(), 6);
  now.show(null);
  assert.equal(now.mode.state().shown, false);
  assert.deepEqual(now.ends().at(-1), { rest_s: 0, fade_s: 2 });
  now.hears(song(), 2);
  assert.equal(now.mode.state().why, 'lights');
  now.show('rings');
  now.hears(song(), 5);
  assert.equal(now.mode.state().shown, true);

  // A page and another program use the same way to the players: theirs go on, and nothing is ended.
  for (const other of ['page', 'program']) {
    const before = now.ends().length;
    now.else = other;
    now.hears(song(), 1);
    assert.deepEqual([now.mode.state().shown, now.mode.state().why, now.ends().length], [false, other, before]);
    now.else = null;
    // Their last picture stands still for a moment and fades: nothing cuts into that.
    const since = now.pictures().length;
    now.hears(song(), 2.4);
    assert.equal(now.pictures().length, since, `after ${other}`);
    now.hears(song(), 8);
    assert.equal(now.mode.state().shown, true);
  }
  now.else = 'code';
  now.hears(song(), 1);
  assert.equal(now.ends().length, 2);
  now.else = null;
  now.hears(song(), 5);

  now.mode.makeWay();
  const { on, ended, shown } = now.mode.state();
  assert.deepEqual([on, ended, shown, now.listening, now.kept.on], [false, 'chosen', false, false, false]);
  now.mode.set({ on: true });
  assert.equal(now.mode.state().ended, null);
});

test('what is there for a moment covers it, and the switch stays on', t => {
  const now = tree(t);
  now.hears(song(), 6);
  now.else = 'moment';
  now.show('rings');
  assert.deepEqual([now.mode.state().shown, now.mode.state().why], [false, 'moment']);
  assert.equal(now.ends().at(-1).fade_s, 1.5);
  const since = now.pictures().length;
  now.hears(song(), 20);
  assert.equal(now.pictures().length, since);
  now.else = null;
  now.hears(song(), 4);
  assert.deepEqual([now.mode.state().shown, now.mode.state().on], [true, true]);
});

test('from one device to another the pictures blend, and the show does not come back in between', t => {
  const now = tree(t, { kept: { on: true, effect: 'equalizer', device: 'nonsense' } });
  assert.equal(now.mode.state().device, null);
  now.hears(song(), 8);
  now.told.length = 0;
  now.mode.set({ device: '0a1b2c' });
  now.from = { id: '0a1b2c', address: '192.0.2.8' };
  now.hears(ballad(), 4);
  assert.deepEqual([now.ends(), now.mode.state().from, now.kept.device], [[], '192.0.2.8', '0a1b2c']);
  const lights = now.pictures().map(({ picture }) => picture.flat().reduce((sum, value) => sum + value, 0));
  const jumps = lights.slice(1).map((light, i) => Math.abs(light - lights[i]));
  assert.ok(Math.max(...jumps.slice(0, 20)) < 0.4 * lights[0], 'no cut into the dark');
});

test('a setting that cannot be kept is an error, but whoever chooses an effect gets it', t => {
  const now = tree(t);
  const before = now.mode.state();
  now.keep = () => {
    throw new Error('full');
  };
  for (const change of [{ on: false }, { effect: 'embers' }, { sensitivity: 1 }]) {
    assert.throws(() => now.mode.set(change), /full/);
    assert.deepEqual(now.mode.state(), before);
  }
  now.mode.makeWay();
  assert.deepEqual([now.mode.state().on, now.mode.state().ended], [false, 'chosen']);
});

test('where nothing may flash, nothing does', t => {
  const now = tree(t, { mayFlash: false, kept: { on: true, effect: 'ripples' } });
  now.hears(song({ bpm: 150 }), 20);
  const watch = flashWatcher(placesOf(LAYOUT));
  const colours = bytes => Array.from({ length: bytes.length / 3 }, (_, i) => bytes.slice(3 * i, 3 * i + 3));
  assert.ok(now.pictures().length > 300);
  for (const { at, picture } of now.pictures()) assert.ok(watch(picture.map(colours), at * 30).score < 1);
});

test('after a flash that must not be, the show stays for a while', t => {
  const shown = [];
  const now = tree(t, {
    openWay: () => ({
      // The hundredth would flash.
      show: () => shown.push(now.time) !== 100,
      rest_s: () => 0.8,
      isFlashing: () => false,
    }),
  });
  now.hears(song(), 20);
  assert.deepEqual(now.ends(), [{ rest_s: 0.8, fade_s: 1.5 }]);
  const pause = shown[100] - shown[99];
  assert.ok(pause > 0.8 + 1.5 + 4.9 && pause < 8, `${pause}`);
});

test('a device that comes back finds the effect that was chosen last', t => {
  const now = tree(t, { kept: { on: true, effect: 'ripples' } });
  now.hears(silence(), 60);
  now.mode.set({ effect: 'embers' });
  now.hears(null, 5);
  now.told.length = 0;
  now.hears(silence(), 6);
  // Embers are red and gold; the rings in the water are mostly blue.
  const isBlue = ([red, , blue]) => blue > 25 && blue > red;
  const colours = bytes => Array.from({ length: bytes.length / 3 }, (_, i) => bytes.slice(3 * i, 3 * i + 3));
  assert.ok(now.pictures().length > 60);
  for (const { picture } of now.pictures()) assert.ok(!picture.some(string => colours(string).some(isBlue)));
});

for (const effect of ['ripples', 'planes', 'lanterns']) {
  test(`when a song is over, ${effect} does not leave the tree dark`, t => {
    const now = tree(t, { kept: { on: true, effect } });
    now.hears(song(), 8);
    now.told.length = 0;
    now.hears(silence(), 20);
    let darkSince = null;
    let longest = 0;
    for (const { at, picture } of now.pictures()) {
      darkSince = Math.max(...picture.flat()) > 25 ? null : darkSince ?? at;
      if (darkSince !== null) longest = Math.max(longest, at - darkSince);
    }
    assert.ok(longest < 1.2, `dark for ${longest} s`);
  });
}

test('another effect blends in, and one that is not known is not taken', t => {
  const now = tree(t);
  now.hears(song(), 8);
  now.mode.set({ effect: 'embers' });
  now.hears(song(), 3);
  assert.equal(now.mode.state().shown, true);
  assert.equal(now.kept.effect, 'embers');
});
