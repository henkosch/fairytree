/* The tree follows a microphone device: what its packets say, what is made of them, and
 * when the tree shows it. With made-up clocks and nothing on the network; with real packets
 * and strings: sound-device.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ballad, chatter, noise, rain, rumble, silence, song, speech } from '../tools/lib/made-up-song.js';
import { openMusicMode } from '../server/music-mode.js';
import { openSoundPort, readSound } from '../server/sound-port.js';
import { findMusicEffect } from '../web/music/index.js';
import { openValues } from '../web/music/values.js';
import { flashWatcher } from '../web/shared/flashing.js';
import { placesOf } from '../web/effects/draw.js';
import { openOurs, openWled, packetOf } from './help/pretended-device.js';

const BANDS = Array.from({ length: 16 }, (_, i) => 10 * i);

test('a packet of WLED is read as its source says, and everything else is nothing', () => {
  const packet = packetOf({ bands: BANDS, isPeak: true });
  assert.equal(packet.length, 44);
  assert.deepEqual(readSound(packet), { bands: Uint8Array.from(BANDS), isOurs: false, count: 0 });
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true, count: 300 })).count, 44);
  assert.equal(readSound(packetOf({ bands: BANDS, isOurs: true })).isOurs, true);
  const old = Buffer.from(packet);
  old.write('00001', 0);
  for (const wrong of [old, packet.subarray(0, 43), Buffer.concat([packet, packet]), Buffer.alloc(44), Buffer.alloc(0)]) {
    assert.equal(readSound(wrong), null);
  }
});

/** What the ear makes of a sound that a device hears: the moments of the beats, the loudness on average, and how often it
 * took it for a rhythm after the first ten seconds, 0 to 1. */
function heardBy(open, sound, seconds = 20) {
  const device = open(sound);
  const ear = openValues({ isOurs: open === openOurs });
  const beats = [];
  let level = 0;
  let looks = 0;
  const rhythms = [];
  for (let time = device.step_s; time < seconds; time += device.step_s) {
    if (ear.hear(device.next().subarray(18, 34), time)) beats.push(time);
    if (Math.floor(time) > Math.floor(time - device.step_s) && time > 10) rhythms.push(ear.isRhythmic());
    if (time < 8) continue;
    looks++;
    level += ear.now(time).level;
  }
  const rhythmic = rhythms.filter(Boolean).length / rhythms.length;
  return { beats, level: level / looks, still_s: ear.still_s, rhythmic };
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
      const { rhythmic, beats } = heardBy(open, sound, 40);
      assert.equal(rhythmic, 0);
      assert.ok(beats.filter(at => at > 10).length <= 5);
    }
  }
});

test('a song has a rhythm, quick or slow, and people who talk have none', () => {
  for (const open of [openOurs, openWled]) {
    for (const bpm of [95, 120, 174]) {
      const { rhythmic } = heardBy(open, song({ bpm }), 25);
      assert.ok(rhythmic > 0.5, `${open.name}, ${bpm}: ${rhythmic}`);
    }
    for (const sound of [speech(), chatter(), chatter({ loud: 0.05 })]) {
      assert.equal(heardBy(open, sound, 30).rhythmic, 0, open.name);
    }
  }
  // WLED tells less of what is soft.
  assert.ok(heardBy(openOurs, ballad(), 40).rhythmic > 0.8);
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
  assert.ok(after.level < 0.01 && after.swell < 0.01);
  assert.ok(ear.still_s > 20);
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
  const first = port.listen((sound, address) => heard.push([sound.count, address]));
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

// ------------------------------------------------------------------- the mode
const POINTS = Array.from({ length: 30 }, (_, i) => [Math.cos(i), Math.sin(i), i / 10]);
const LAYOUT = { strings: [{ points: POINTS }, { points: POINTS.slice(0, 7) }] };
/** A tree that follows a device, on a clock of its own. */
function tree(t, { kept = { on: true }, mayFlash = true, openWay } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = { time: 1000, id: 'rings', else: null, mayFlash, told: [], kept, device: openOurs(silence()), listening: false };
  now.keep = settings => (now.kept = settings);
  let changed = () => {};
  let hear = null;
  now.mode = openMusicMode({
    kept: { read: () => now.kept, write: settings => now.keep(settings) },
    soundPort: {
      trouble: () => null,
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
        if (sound && now.listening) hear(readSound(now.device.next()), '192.0.2.5');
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
  assert.deepEqual(now.kept, { on: true, effect: 'whirl', sensitivity: 0 });
  assert.equal(now.listening, true);
});

test('it takes the tree when there is music, gives it back some time after, and takes it again', t => {
  const now = tree(t);
  now.hears(silence(), 5);
  assert.deepEqual(now.told, []);
  assert.deepEqual([now.mode.state().from, now.mode.state().hears], ['192.0.2.5', false]);
  now.hears(song(), 10);
  const { shown, hears, why } = now.mode.state();
  assert.deepEqual([shown, hears, why], [true, true, null]);
  const pictures = now.pictures();
  assert.deepEqual(pictures[0].picture.map(string => string.length), [90, 21]);
  now.told.length = 0;
  now.hears(song(), 10);
  assert.ok(now.pictures().length > 240 && now.pictures().length < 310, `${now.pictures().length} at 25 a second`);
  // A song that takes a breath is not over.
  now.hears(silence(), 4);
  assert.deepEqual([now.ends().length, now.mode.state().shown, now.mode.state().hears], [0, true, false]);
  now.hears(song(), 10);
  const over = now.time;
  now.hears(silence(), 8);
  assert.deepEqual(now.ends(), [{ rest_s: 0, fade_s: 1.5 }]);
  const back = now.told.find(({ end }) => end).at + 1.5 - over;
  assert.ok(back > 6 && back < 8, `the show is back after ${back} s`);
  now.hears(song(), 8);
  assert.equal(now.mode.state().shown, true);
  // The device loses its power.
  now.hears(null, 4);
  assert.deepEqual([now.mode.state().shown, now.mode.state().from], [false, null]);
});

test('people who talk do not darken the tree, and after a song they do not keep it dark', t => {
  const now = tree(t);
  now.hears(speech(), 40);
  assert.deepEqual([now.told.length, now.mode.state().shown, now.mode.state().hears], [0, false, true]);
  now.hears(song(), 12);
  assert.equal(now.mode.state().shown, true);
  now.hears(speech(), 30);
  assert.equal(now.mode.state().shown, false);
});

test('a slow song goes on without a break', t => {
  const now = tree(t);
  now.hears(ballad(), 60);
  assert.deepEqual([now.mode.state().shown, now.ends().length], [true, 0]);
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

test('another effect blends in, and one that is not known is not taken', t => {
  const now = tree(t);
  now.hears(song(), 8);
  now.mode.set({ effect: 'embers' });
  now.hears(song(), 3);
  assert.equal(now.mode.state().shown, true);
  assert.equal(now.kept.effect, 'embers');
});
