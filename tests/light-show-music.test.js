/* The music of a light show on many devices: what time it is on the server, a song that begins at a moment and stays with
 * it, and how late and loud a loudspeaker is by its beeps (frontend/panels/light-shows/). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openAudioClock } from '../frontend/panels/light-shows/audio-clock.js';
import { agreed, beep, findBeep } from '../frontend/panels/light-shows/beeps.js';
import { openRecording, resultOf } from '../frontend/panels/light-shows/measuring.js';
import { openServerClock } from '../frontend/panels/light-shows/server-clock.js';
import { openSongPlayer } from '../frontend/panels/light-shows/song-player.js';

/** Chance that is the same every time. */
function chance(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test('the quickest answer says best what time it is on the server', () => {
  const clock = openServerClock(), random = chance(3), ahead = 1234.5;
  assert.equal(clock.ahead_s(0), null);
  for (let i = 0; i < 30; i++) {
    const sent_s = i, there = 0.002 + 0.08 * random() ** 3, back = 0.002 + 0.08 * random() ** 3;
    const received_s = sent_s + there + ahead, answered_s = received_s + 0.001;
    clock.note({ sent_s, received_s, answered_s, got_s: answered_s - ahead + back });
  }
  assert.ok(Math.abs(clock.ahead_s(30) - ahead) < 0.003, `${clock.ahead_s(30) - ahead}`);
  // The server is started anew, and its clock with it.
  clock.note({ sent_s: 31, received_s: 5.004, answered_s: 5.004, got_s: 31.008 });
  assert.ok(Math.abs(clock.ahead_s(32) - (5 - 31)) < 0.001);
});

test('the clock of the sound: the middle of what the browser says, and nothing absurd', () => {
  let now = 100;
  const context = { currentTime: 0, baseLatency: 0.01, getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }) };
  const clock = openAudioClock(context, () => now);
  for (const jumps of [0, 0.004, -0.004, 0.002, 0.3]) {
    now += 0.2;
    context.currentTime = now - 90 + 0.01 + jumps;
    clock.look();
  }
  assert.ok(Math.abs(clock.timeOf(200) - 110.002) < 1e-6);
  clock.startOver();
  context.getOutputTimestamp = () => ({ contextTime: now - 90.02, performanceTime: 1000 * now });
  assert.ok(Math.abs(clock.timeOf(200) - 109.98) < 1e-6, 'it says itself what is heard now');
  clock.startOver();
  context.getOutputTimestamp = () => ({ contextTime: 1, performanceTime: 7e9 });
  assert.ok(Math.abs(clock.timeOf(200) - 110.3) < 1e-6);
});

/** A made-up AudioContext: what plays, and from which second at which time. */
function madeUpContext() {
  const context = { currentTime: 10, destination: {}, sources: [] };
  const param = () => {
    const calls = [];
    const note = name => (...how) => calls.push([name, ...how]);
    return {
      value: 1, calls, setValueAtTime: note('set'), linearRampToValueAtTime: note('ramp'), cancelScheduledValues: note('cancel'),
      setTargetAtTime: note('target'),
    };
  };
  context.createGain = () => ({ gain: param(), connect: next => next });
  context.createBufferSource = () => {
    const source = {
      playbackRate: { value: 1 },
      connect: next => next,
      start: (time, second) => Object.assign(source, { time, second }),
      stop: time => (source.over = time),
    };
    context.sources.push(source);
    return source;
  };
  return context;
}
const SONG = { buffer: { duration: 90 }, from_s: 0, seconds: 92 };

test('a song begins at its moment, and one that comes later comes in at the right place', () => {
  const early = madeUpContext();
  openSongPlayer(early).follow(SONG, 12.5);
  assert.deepEqual([early.sources[0].time, early.sources[0].second], [12.5, 0]);
  const late = madeUpContext(), player = openSongPlayer(late);
  player.follow(SONG, -20);
  const [{ time, second }] = late.sources;
  assert.ok(time > 10 && Math.abs(time - second + 20) < 1e-9);
  const over = madeUpContext();
  openSongPlayer(over).follow(SONG, -85);
  assert.equal(over.sources.length, 0, 'the song is over');
  const middle = madeUpContext();
  openSongPlayer(middle).follow({ ...SONG, from_s: 30 }, 12);
  assert.deepEqual([middle.sources[0].time, middle.sources[0].second], [42, 30]);
});

test('it stays with its moment: unheard if it is a little off, with a jump if it is much', () => {
  const context = madeUpContext(), player = openSongPlayer(context);
  player.follow(SONG, 11);
  // It is known better by now, and nothing is heard yet.
  player.follow(SONG, 11.01);
  assert.deepEqual(context.sources.map(({ time }) => time), [11, 11.01]);
  // The clock of the sound is a little too slow: a twenty thousandth.
  let zero = 11.01;
  const off = [];
  for (let i = 0; i < 5 * 80; i++) {
    context.currentTime += 0.2;
    zero += 0.2 * 0.00005 * (i < 200 ? 1 : -3);
    player.follow(SONG, zero);
    off.push(Math.abs(player.beginning() - zero));
    assert.ok(Math.abs(context.sources.at(-1).playbackRate.value - 1) <= 0.002);
  }
  assert.equal(context.sources.length, 2, 'without a jump');
  assert.ok(Math.max(...off) < 0.004, `${Math.max(...off)} s`);
  player.follow(SONG, zero + 0.2);
  assert.equal(context.sources.length, 3);
  assert.ok(Math.abs(player.beginning() - zero - 0.2) < 1e-9);
  player.stop();
  assert.equal(player.beginning(), null);
});

const RATE = 48000;
/** A room: noise and a hum, and each beep `late_s` after its turn, with echoes, one of them louder than the beep. */
function roomWith({ turns, turn_s, noise, seed }) {
  const random = chance(seed), sound = new Float32Array(Math.round((turns.length * turn_s + 1.5) * RATE));
  for (let i = 0; i < sound.length; i++) {
    sound[i] = noise * (2 * random() - 1) + 0.02 * Math.sin(0.0131 * i);
  }
  const its = beep(RATE);
  const put = (at_s, loud) => {
    const from = Math.round(at_s * RATE);
    for (let i = 0; i < its.length && from + i < sound.length; i++) sound[from + i] += loud * its[i];
  };
  turns.forEach((one, turn) => {
    if (!one) return;
    const at = 0.5 + turn * turn_s + one.late_s;
    put(at, one.loud);
    for (const [later, share] of [[0.0071, 0.6], [0.019, 1.3], [0.043, 0.5], [0.11, 0.3]]) put(at + later, share * one.loud);
  });
  return sound;
}
const TURN_S = 1.5;

test('beeps give how late each loudspeaker is, to within 5 ms, with noise and echoes', () => {
  const late = { hifi: 0.031, box: 0.214, telephone: 0.012, television: 1.05 };
  const loud = { hifi: 0.3, box: 0.15, telephone: 0.05, television: 0.02 };
  const ids = Object.keys(late), order = [...ids, ...ids, ...ids];
  const turns = order.map(id => ({ late_s: late[id], loud: loud[id] }));
  // Somebody shuts a door while the box is heard for the second time.
  turns[5] = null;
  const sound = roomWith({ turns, turn_s: TURN_S, noise: 0.04, seed: 7 });
  let now = 50;
  const recording = openRecording(RATE, () => now), random = chance(1);
  for (let at = 0; at < sound.length; at += 512) {
    const piece = sound.subarray(at, at + 512);
    // The sound comes to the page 40 ms later at best, once more, once less.
    now = 50 + (at + piece.length) / RATE + 0.04 + 0.02 * random();
    recording.hear(piece);
  }
  const { found, unheard } = resultOf({ recording, rate: RATE, starts_s: 50.5, turn_s: TURN_S, order, own: 'telephone' });
  assert.deepEqual(unheard, []);
  for (const { id, delay_s } of found) {
    assert.ok(Math.abs(delay_s - (late[id] - late.telephone)) < 0.005, `${id}: ${delay_s}`);
  }
  const volumes = Object.fromEntries(found.map(({ id, volume = null }) => [id, volume]));
  assert.equal(volumes.telephone, null, 'it is beside its own microphone');
  assert.equal(volumes.television, 1, 'the quietest stays as it is');
  assert.ok(Math.abs(volumes.box - 0.25) < 0.01 && volumes.hifi === 0.25, 'nothing gets quieter than a quarter');
});

test('the louder one is turned down to the quieter one', () => {
  const order = ['a', 'b', 'a', 'b', 'a', 'b'];
  const turns = order.map(id => (id === 'a' ? { late_s: 0.02, loud: 0.3 } : { late_s: 0.05, loud: 0.18 }));
  const sound = roomWith({ turns, turn_s: TURN_S, noise: 0.01, seed: 2 });
  let now = 0;
  const steady = openRecording(RATE, () => now);
  now = sound.length / RATE;
  steady.hear(sound);
  const { found } = resultOf({ recording: steady, rate: RATE, starts_s: 0.5, turn_s: TURN_S, order });
  assert.deepEqual(found.map(({ id, delay_s }) => [id, delay_s]), [['a', 0], ['b', 0.03]]);
  assert.ok(Math.abs(found[0].volume - 0.6) < 0.03 && found[1].volume === 1, JSON.stringify(found));
});

test('what is not heard is not guessed', () => {
  const noise = roomWith({ turns: [null], turn_s: TURN_S, noise: 0.2, seed: 11 });
  assert.equal(findBeep(noise, RATE), null);
  assert.equal(findBeep(new Float32Array(RATE), RATE), null);
  assert.equal(findBeep(new Float32Array(10), RATE), null);
  const heard = late_s => ({ late_s, loudness: 1 });
  assert.equal(agreed([null, null, null]), null);
  assert.equal(agreed([heard(0.2), null, null]), null);
  assert.equal(agreed([heard(0.2), heard(0.5), null]), null, 'they do not agree');
  assert.ok(Math.abs(agreed([heard(0.2), heard(0.9), heard(0.204)]).late_s - 0.202) < 1e-9, 'one was something else');
});
