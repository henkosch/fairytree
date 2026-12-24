/* The ear learns its room (effects/engine/hearing/scale.js): how quiet it is there, and how loud
 * music gets, however much or little the microphone gives. With sound that nobody has
 * recorded, for the microphone of a page and for both kinds of devices.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { RATE, carol, inRoom, noise, rain, rumble, rustling, samplesOf, silence, song, wall } from '../tools/lib/made-up-song.js';
import { openPageEar } from '../effects/engine/hearing/page-ear.js';
import { openDeviceEar } from '../effects/engine/hearing/device-ear.js';
import { openOurs, openWled } from './help/pretended-device.js';

/** What the three kinds of ears make of a sound: { time, level, bass, middle, treble, pitches, loudness, counted } many
 * times a second. */
const EARS = {
  page(sound, seconds) {
    const ear = openPageEar({ rate: RATE });
    return Array.from({ length: 50 * seconds }, (_, i) => {
      ear.hear(samplesOf(sound, 1 / 50, i / 50));
      return { ...ear.piece, time: (i + 1) / 50, loudness: ear.loudness, counted: ear.counted };
    });
  },
  ours: (sound, seconds) => heardByDevice(openOurs, sound, seconds),
  wled: (sound, seconds) => heardByDevice(openWled, sound, seconds),
};
function heardByDevice(open, sound, seconds) {
  const device = open(sound);
  const ear = openDeviceEar({ isOurs: open === openOurs });
  let counted = 0;
  return Array.from({ length: Math.floor(seconds / device.step_s) }, (_, i) => {
    const time = (i + 1) * device.step_s;
    if (ear.hear(device.next().subarray(18, 34), time)) counted++;
    return { ...ear.piece, time, loudness: ear.loudness, counted };
  });
}
const between = (heard, from, to) => heard.filter(({ time }) => time >= from && time < to);
const share = (list, part) => list.toSorted((a, b) => a - b)[Math.floor(part * (list.length - 1))];
const average = list => list.reduce((sum, one) => sum + one, 0) / list.length;
/** How loud it is on the whole, and how much it moves: the soft moments and the loud ones. */
function rangeOf(heard, name = 'level') {
  const values = heard.map(one => one[name]);
  return { soft: share(values, 0.1), middle: share(values, 0.5), loud: share(values, 0.9) };
}
const beatsIn = heard => heard.at(-1).counted - heard[0].counted;

/** So loud a carol is in the background: its loudest strokes are some 35 dB above the quiet of the room. */
const SOFT = 0.05;

test('soft music in the background moves the lights as much as one that is 20 dB louder', () => {
  for (const [name, hear] of [['ours', EARS.ours], ['page', EARS.page]]) {
    const [weak, strong] = [1, 10].map(times => between(hear(inRoom(carol({ loud: SOFT * times }), { level_db: -72 }), 30), 14, 30));
    for (const heard of [weak, strong]) {
      const { soft, loud } = rangeOf(heard);
      assert.ok(loud > 0.55 && loud - soft > 0.4, `${name}: from ${soft} to ${loud}`);
      const beats = beatsIn(heard);
      assert.ok(beats > 16, `${name}: ${beats} beats`);
    }
    assert.ok(Math.abs(rangeOf(weak).middle - rangeOf(strong).middle) < 0.2, name);
  }
});

test('a song that hardly stands out of the room stirs the lights, and no more', () => {
  const heard = between(EARS.ours(inRoom(carol({ loud: 0.01 }), { level_db: -72 }), 30), 14, 30);
  const { loud } = rangeOf(heard);
  assert.ok(loud > 0.3 && loud < 0.8 && beatsIn(heard) > 5, `${loud}, ${beatsIn(heard)} beats`);
});

test('one stroke that is much louder does not press all others down', () => {
  const crash = time => (time % 8 < 0.05 ? 10 : 1) * carol({ loud: 0.05 })(time);
  for (const hear of [EARS.ours, EARS.page]) {
    const { middle, loud } = rangeOf(between(hear(inRoom(crash), 32), 10, 32));
    assert.ok(middle > 0.2 && loud > 0.8, `${middle} ${loud}`);
  }
});

/** How far the pitches go down and up, on average of the six: { soft, middle, loud }. */
function pitchesOf(heard) {
  const each = heard[0].pitches.map((_, i) => rangeOf(heard.map(({ pitches }) => ({ level: pitches[i] }))));
  return Object.fromEntries(['soft', 'middle', 'loud'].map(end => [end, average(each.map(range => range[end]))]));
}
function assertItMovesAll(heard, what) {
  const { soft, middle, loud } = pitchesOf(heard);
  assert.ok(soft < 0.35 && middle > 0.25 && middle < 0.8 && loud > 0.85, `${what}: ${soft} ${middle} ${loud}`);
}
test('dense and loud music, which never comes near the quiet of the room, moves the pitches from bottom to top', () => {
  const party = wall();
  const starts = time => (time < 15 ? 0 : party(time));
  for (const [name, hear] of [['ours', EARS.ours], ['page', EARS.page]]) {
    const heard = hear(inRoom(starts, { level_db: -72 }), 40);
    assertItMovesAll(between(heard, 20, 26), `${name}, soon`);
    assertItMovesAll(between(heard, 30, 40), name);
    assert.ok(rangeOf(between(heard, 30, 40), 'swell').soft > 0.6, 'and it is still told that it is loud');
  }
});

test('when it gets much louder, or softer again, the whole scale is in use after some seconds', () => {
  const party = wall();
  const jumps = time => (time > 15 && time < 27 ? 1 : 0.18) * party(time);
  for (const [name, hear] of [['ours', EARS.ours], ['page', EARS.page]]) {
    const heard = hear(inRoom(jumps, { level_db: -72 }), 39);
    for (const [from, to] of [[8, 15], [20, 27], [32, 39]]) assertItMovesAll(between(heard, from, to), `${name}, from ${from}`);
  }
});

test('it moves within three seconds, in the middle of a song and after silence', () => {
  const later = time => carol()(time + 7.3);
  const begins = time => (time < 5 ? 0 : carol()(time));
  for (const [name, hear] of Object.entries(EARS)) {
    for (const [sound, at] of [[later, 0], [begins, 5], [inRoom(begins), 5]]) {
      const first = between(hear(sound, at + 3), at, at + 3);
      assert.ok(Math.max(...first.map(({ level }) => level)) > 0.6, `${name}, from ${at}`);
      assert.ok(beatsIn(first) >= 2, `${name}, from ${at}: ${beatsIn(first)}`);
    }
  }
});

test('a soft song soon has the whole scale after a loud one, but a soft verse begins softer than the chorus was', () => {
  const fromSecond16 = less => time => (time < 16 ? 1 : less) * song()(time);
  for (const hear of [EARS.ours, EARS.page]) {
    const after = hear(inRoom(fromSecond16(0.03), { level_db: -75 }), 40);
    assert.ok(rangeOf(between(after, 32, 40)).loud > 0.7);
    const verse = hear(inRoom(fromSecond16(0.3), { level_db: -75 }), 20);
    const levelIn = (from, to) => average(between(verse, from, to).map(({ level }) => level));
    assert.ok(levelIn(16, 18) < 0.8 * levelIn(10, 14), `${levelIn(16, 18)} ${levelIn(10, 14)}`);
  }
});

test('a quiet room is quiet, however soft it is and whatever hisses in it', () => {
  const rooms = { silence: silence(), hiss: noise({ loud: 0.0005 }), room: rain({ level_db: -72 }), 'a louder one': rain({ level_db: -55 }) };
  for (const [name, hear] of Object.entries(EARS)) {
    for (const [room, sound] of Object.entries(rooms)) {
      const heard = between(hear(sound, 40), 15, 40); // it begins with nothing, and has to learn the room first
      assert.ok(Math.max(...heard.map(({ loudness }) => loudness)) < 0.25, `${name}, ${room}`);
      assert.ok(beatsIn(heard) <= 1, `${name}, ${room}: ${beatsIn(heard)} beats`);
    }
  }
});

test('in a silent room slippers do not make the lights leap', () => {
  for (const [name, hear] of Object.entries(EARS)) {
    const heard = between(hear(inRoom(rustling(), { level_db: -72 }), 60), 20, 60);
    const loudest = share(heard.flatMap(({ level, pitches }) => [level, ...pitches]), 0.98);
    assert.ok(loudest < 0.4 && beatsIn(heard) <= 6, `${name}: ${loudest}, ${beatsIn(heard)} beats`);
  }
});

test('ten minutes of dense and loud music do not make it deaf', () => {
  const device = openOurs(inRoom(wall(), { level_db: -72 }));
  const minute = Array.from({ length: 60 / device.step_s }, () => device.next().subarray(18, 34));
  const ear = openDeviceEar({ isOurs: true });
  const heard = [];
  for (let i = 0; i < 10 * minute.length; i++) {
    const time = (i + 1) * device.step_s;
    ear.hear(minute[i % minute.length], time);
    if (time > 570) heard.push(ear.piece);
  }
  assertItMovesAll(heard, 'after ten minutes');
});

test('a fan or a cooker hood that is switched on is the quiet of the room before long, and music is heard beside it', () => {
  for (const [name, hear] of Object.entries(EARS)) {
    for (const machine of [noise({ loud: 0.02 }), rumble()]) {
      const heard = hear(inRoom(time => (time < 5 ? 0 : machine(time)) + (time < 45 ? 0 : 0.2 * song()(time))), 55);
      assert.ok(rangeOf(between(heard, 20, 45), 'loudness').loud < 0.3, `${name}, 15 seconds later`);
      assert.ok(beatsIn(between(heard, 6, 45)) < 5, name);
      if (name !== 'wled') assert.ok(beatsIn(between(heard, 46, 55)) > 9, `${name}: ${beatsIn(between(heard, 46, 55))}`);
    }
  }
});

test('a chord that is held in a song does not become silence', () => {
  const beat = time => 0.5 * Math.exp(-(time % 0.5) / 0.05) * Math.sin(2 * Math.PI * 70 * time);
  const chord = time => 0.2 * Math.sin(2 * Math.PI * 440 * time);
  const heard = EARS.page(inRoom(time => beat(time) + (time < 8 ? 0 : chord(time)), { level_db: -75 }), 24);
  assert.ok(rangeOf(between(heard, 20, 24), 'middle').soft > 0.5);
});

test('whatever pace the sound of a microphone has, every number is one', () => {
  for (const rate of [8000, 11025, 16000, 22050, 44100, 48000, 96000]) {
    const ear = openPageEar({ rate });
    const sound = song();
    let loudest = 0;
    for (let i = 0; i < 6 * rate; i += 400) {
      ear.hear(Float32Array.from({ length: 400 }, (_, k) => sound((i + k) / rate)));
      const { level, bass, middle, treble, swell, flow, pitches } = ear.piece;
      const all = [level, bass, middle, treble, swell, ...pitches];
      assert.ok(all.every(value => value >= 0 && value <= 1) && Number.isFinite(flow), `${rate}: ${all}`);
      loudest = Math.max(loudest, level);
    }
    assert.ok(loudest > 0.6 && ear.counted > 4, `${rate}: ${loudest}, ${ear.counted} beats`);
  }
});

test('packets that are lost do not teach it another room', () => {
  const ear = openDeviceEar({ isOurs: true });
  const device = openOurs(rain({ level_db: -45 }));
  let loudest = 0;
  for (let time = 0; time < 40; time += device.step_s) {
    const bands = device.next().subarray(18, 34);
    if (time % 10 > 9) continue; // a second without any
    ear.hear(bands, time);
    if (time > 19) loudest = Math.max(loudest, ear.loudness);
  }
  assert.ok(loudest < 0.25, `${loudest}`);
});
