/* What listens to music, with sound that nobody has recorded; the effects that follow
 * it; and the way of their pictures to the lights, with made-up clocks. In a browser and on
 * lights: music.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { RATE, clicks, noise, samplesOf, silence, song, speech } from '../tools/lib/made-up-song.js';
import { openReceived } from '../player/received.js';
import { openLive } from '../server/live.js';
import { openSteady } from '../server/steady.js';
import { onTree, strings } from '../web/effects/draw.js';
import { openCalming } from '../web/music/calming.js';
import { openHearing } from '../web/music/hearing.js';
import { MUSIC_EFFECTS, drawMusic, findMusicEffect } from '../web/music/index.js';
import { openSpectrum } from '../web/music/spectrum.js';
import { flashWatcher } from '../web/shared/flashing.js';
import { EFFECTS } from '../web/effects/index.js';

const FPS = 30;
/** Hears `seconds` of a sound and calls look(sound of this moment, seconds) thirty times a second. */
function listen(sound, seconds, look, { sensitivity = 0, rate = RATE } = {}) {
  const hearing = openHearing({ rate });
  hearing.setSensitivity(sensitivity);
  for (let picture = 0; picture < seconds * FPS; picture++) {
    hearing.hear(samplesOf(sound, 1 / FPS, picture / FPS));
    look(hearing.now(), hearing.time);
  }
  return hearing;
}
/** The moments of the beats that were heard, and the average of a level after the first seconds. */
function heardIn(sound, { seconds = 20, after = 8, ...how } = {}) {
  const beats = [];
  const sums = { level: 0, bass: 0, middle: 0, treble: 0 };
  let looks = 0;
  listen(
    sound,
    seconds,
    (now, time) => {
      for (const beat of now.beats) if (!beats.some(({ number }) => number === beat.number)) beats.push({ ...beat, at: time - beat.age });
      if (time < after) return;
      looks++;
      for (const part of Object.keys(sums)) sums[part] += now[part];
    },
    how,
  );
  const average = Object.fromEntries(Object.entries(sums).map(([part, sum]) => [part, sum / looks]));
  return { beats, average };
}

test('a tone is found at its pitch, as strong as it is', () => {
  const size = 1024;
  const strengths = openSpectrum(size)(samplesOf(time => 0.5 * Math.sin(2 * Math.PI * 1500 * time), size / RATE));
  const strongest = strengths.indexOf(Math.max(...strengths));
  assert.equal(strongest, Math.round((1500 * size) / RATE));
  assert.ok(Math.abs(strengths[strongest] - 0.5) < 0.05, `${strengths[strongest]}`);
  assert.ok(strengths[strongest + 20] < 0.001);
});

test('every tick at 120 beats a minute is heard at its moment, and nothing else', () => {
  const { beats } = heardIn(clicks({ bpm: 120 }));
  const late = beats.slice(1).map(({ at }) => at - Math.round(at * 2) / 2);
  assert.ok(beats.length >= 38 && beats.length <= 40, `${beats.length} beats in 20 seconds`);
  assert.ok(late.every(seconds => seconds > -0.012 && seconds < 0.03), late.map(s => s.toFixed(3)).join(' '));
});

test('the beat of a song is heard, loud or quiet, and through the noise of a room', () => {
  const hum = noise({ loud: 0.004 });
  const quiet = song({ bpm: 130, loud: 0.05 });
  const cases = { loud: song({ bpm: 130, loud: 0.9 }), quiet, 'in a room': time => quiet(time) + hum(time) };
  for (const [name, sound] of Object.entries(cases)) {
    const { beats, average } = heardIn(sound);
    const beat_s = 60 / 130;
    // The last bar of eight has no drums.
    const strokes = Array.from({ length: 28 }, (_, i) => i * beat_s).slice(4);
    const found = strokes.filter(at => beats.some(beat => Math.abs(beat.at - at) < 0.05));
    assert.ok(found.length > 0.8 * strokes.length, `${name}: ${found.length} of ${strokes.length}`);
    assert.ok(average.level > 0.2 && average.level < 0.7, `${name}: ${average.level.toFixed(2)}`);
  }
});

test('silence is nothing, and a fan is soon taken for silence', () => {
  const nothing = heardIn(silence());
  assert.deepEqual([nothing.beats.length, nothing.average.level], [0, 0]);
  assert.equal(heardIn(noise({ loud: 0.001 })).beats.length, 0, 'a quiet room');
  const fan = heardIn(noise({ loud: 0.05 }), { seconds: 30, after: 15 });
  assert.ok(fan.average.level < 0.3, `${fan.average.level}`);
  assert.ok(fan.beats.filter(({ at }) => at > 10).length < 6, 'hardly a beat in it');
});

test('somebody who talks makes no more beats than syllables, and no sound breaks anything', () => {
  const { beats, average } = heardIn(speech());
  assert.ok(beats.length < 4.5 * 20, `${beats.length}`);
  assert.ok(average.treble < 0.2, 'a voice is not high');
  const wild = time => (Math.sin(1e5 * time * time) > 0 ? 1 : -1);
  listen(wild, 5, ({ level, bass, middle, treble, swell, flow }) => {
    for (const value of [level, bass, middle, treble, swell]) assert.ok(value >= 0 && value <= 1);
    assert.ok(Number.isFinite(flow));
  });
});

test('the sensitivity decides what is too soft to count', () => {
  const whisper = song({ loud: 0.002 });
  assert.ok(heardIn(whisper, { sensitivity: -1 }).average.level < 0.01);
  assert.ok(heardIn(whisper, { sensitivity: 1 }).average.level > 0.15);
});

test('what was heard a moment ago can be asked for, and the flow stands still in silence', () => {
  const stops = time => (time < 5 ? song()(time) : 0);
  const heard = [];
  listen(stops, 10, now => heard.push(now));
  const last = heard.at(-1);
  assert.equal(last.ago(7).level, 0, 'longer ago than it remembers');
  assert.ok(heard[5 * FPS].ago(1).level > 0);
  assert.ok(last.flow - heard[8 * FPS].flow < 1e-6);
  assert.ok(last.flow > 1 && last.flow < 5);
  assert.ok(heard.every((now, i) => !i || now.flow >= heard[i - 1].flow), 'it never goes back');
});

// -------------------------------------------------------------- the effects
/** Trees of other shapes than the usual one: a short string, and three of them. */
const cone = (leds, turns) => ({
  points: Array.from({ length: leds }, (_, i) => {
    const height = i / Math.max(1, leds - 1);
    const angle = 2 * Math.PI * turns * height;
    return [(1 - height) * Math.cos(angle), (1 - height) * Math.sin(angle), 2.5 * height];
  }),
});
const TREES = [{ strings: [cone(50, 5)] }, { strings: [cone(120, 9), cone(1, 1), cone(200, 14)] }];

test('they have a list of their own, and the usual effects know nothing of them', async () => {
  const ids = MUSIC_EFFECTS.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(findMusicEffect('gone'), MUSIC_EFFECTS[0]);
  assert.ok(!EFFECTS.some(effect => MUSIC_EFFECTS.includes(effect)));
  for (const language of ['en', 'hu']) {
    const { effects } = (await import(`../web/locales/${language}/music.js`)).default;
    assert.deepEqual(Object.keys(effects).sort(), ids.toSorted());
    for (const { title, story } of Object.values(effects)) assert.ok(title && story);
  }
});

test('they draw every LED of any tree, never brighter than it can be, and the same twice', () => {
  for (const layout of TREES) {
    const sizes = layout.strings.map(({ points }) => points.length);
    onTree(layout, () => {
      listen(song({ bpm: 130 }), 6, (now, time) => {
        for (const effect of MUSIC_EFFECTS) {
          const picture = drawMusic(effect, time, now);
          assert.deepEqual(picture.map(string => string.length), sizes, effect.id);
          const isGood = value => Number.isInteger(value) && value >= 0 && value <= 255;
          assert.ok(picture.flat(2).every(isGood), effect.id);
        }
      });
    });
  }
  const hearing = listen(song(), 6, () => {});
  for (const effect of MUSIC_EFFECTS) {
    assert.deepEqual(drawMusic(effect, 6, hearing.now()), drawMusic(effect, 6, hearing.now()), effect.id);
  }
});

const lightOf = picture => {
  const all = picture.flat();
  return all.reduce((sum, colour) => sum + Math.max(...colour), 0) / all.length;
};

test('they are dark in silence, few lights are bright, and they differ from moment to moment', () => {
  const stops = time => (time < 10 ? song()(time) : 0);
  const seen = MUSIC_EFFECTS.map(effect => ({ effect, lights: [], bright: [] }));
  listen(stops, 20, (now, time) => {
    for (const { effect, lights, bright } of seen) {
      const picture = drawMusic(effect, time, now);
      lights.push(lightOf(picture));
      bright.push(picture.flat().filter(colour => Math.max(...colour) > 170).length / picture.flat().length);
    }
  });
  for (const { effect, lights, bright } of seen) {
    const music = lights.slice(5 * FPS, 10 * FPS);
    assert.ok(Math.max(...music) > 15 && Math.max(...music) < 110, `${effect.id}: ${Math.max(...music)}`);
    assert.ok(Math.max(...bright) < 0.35, `${effect.id}: ${Math.max(...bright)}`);
    assert.equal(lights.at(-1), 0, `${effect.id} goes out when the music does`);
  }
});

/** For each effect the worst score of the flashing rule while it follows a sound; from 1 on it flashes. `openChange()`
 * makes a function that changes the pictures of one before they are looked at. */
function scoresOf(sound, seconds, openChange = () => picture => picture) {
  const scores = MUSIC_EFFECTS.map(effect => ({ effect, watch: flashWatcher(strings()), change: openChange(), worst: 0 }));
  listen(sound, seconds, (now, time) => {
    for (const one of scores) {
      const picture = one.change(drawMusic(one.effect, time, now), time);
      one.worst = Math.max(one.worst, one.watch(picture, time * FPS).score);
    }
  });
  return scores.map(({ effect, worst }) => [effect.id, worst]);
}
test('at 130 beats a minute none of them counts as flashing', () => {
  for (const [name, sound] of Object.entries({ song: song({ bpm: 130 }), clicks: clicks({ bpm: 130 }) })) {
    for (const [id, score] of scoresOf(sound, 25)) assert.ok(score < 1, `${id}, ${name}: ${score.toFixed(2)}`);
  }
});

test('where nothing may flash, whatever is drawn is made so soft that it does not', () => {
  const all = colour => strings().map(string => string.map(() => colour));
  const strobe = (hertz, on, off) => time => all(Math.floor(2 * hertz * time) % 2 ? on : off);
  const wild = [1, 2.2, 5, 12].flatMap(hertz => [
    strobe(hertz, [255, 255, 255], [0, 0, 0]),
    strobe(hertz, [255, 0, 0], [0, 0, 255]),
  ]);
  // They do not always come evenly.
  const steps = [Array(300).fill(1 / FPS), Array.from({ length: 300 }, (_, i) => (i % 23 ? 0.02 : 0.3))];
  for (const wanted of wild) {
    for (const pauses of steps) {
      const calm = openCalming(strings());
      const watch = flashWatcher(strings());
      let time = 0;
      let brightest = 0;
      for (const pause of pauses) {
        time += pause;
        const picture = calm(wanted(time), time);
        assert.ok(watch(picture, time * FPS).score < 1);
        brightest = Math.max(brightest, lightOf(picture));
      }
      assert.ok(brightest > 5, 'it is not simply dark');
    }
  }
  const scores = scoresOf(song({ bpm: 175 }), 15, () => openCalming(strings()));
  for (const [id, score] of scores) assert.ok(score < 1, id);
});

// -------------------------------------------------------- the way to the lights
const TREE = { strings: [cone(2, 1), cone(3, 1)] };
const SIZE = 3 * 5;
/** A server's side of it with a made-up clock, and what the players are told. */
function openWay({ flashing = true } = {}) {
  const way = { time: 100, told: [], flashing };
  const show = { get: () => ({ id: 'rings', fade_s: 1 }), start: () => 90, onChange() {} };
  way.live = openLive({
    show,
    lights: { flashing: () => way.flashing },
    layout: () => TREE,
    supervisor: () => ({
      setLive: message => way.told.push({ live: message }),
      addPictures: (...given) => way.told.push({ ahead: given }),
      receive: parts => way.told.push({ now: parts.map(({ rgb, eased }) => [[...Buffer.from(rgb, 'base64')], eased]) }),
      endReceived: end => way.told.push({ end }),
    }),
    isMeasuring: () => false,
    gently() {},
    clock: () => way.time,
  });
  return way;
}
const grey = value => new Uint8Array(SIZE).fill(value);

test('a picture that follows music is handed on at once, and one that was overtaken is left out', async t => {
  const way = openWay();
  t.after(() => way.live.close());
  const { token, leds, lead_s } = await way.live.begin({ quick: true });
  assert.deepEqual([leds, lead_s, way.live.isQuick()], [[2, 3], 0, false]);
  assert.deepEqual(way.live.pictures(token, 1, grey(50)), { due: 1 });
  assert.equal(way.live.isQuick(), true);
  assert.deepEqual(way.told, [{ now: [[Array(6).fill(50), true], [Array(9).fill(50), true]] }]);
  way.live.pictures(token, 0, grey(10));
  way.live.pictures(token, 1, grey(10));
  assert.equal(way.told.length, 1, 'older than what is seen');
  assert.throws(() => way.live.pictures(token, 2, new Uint8Array(2 * SIZE)), { status: 400 });
  assert.throws(() => way.live.pictures('another', 2, grey(1)), { status: 410 });
  await assert.rejects(way.live.begin({ quick: true }), { status: 409, message: 'busy' });
  way.live.end('chosen');
  assert.ok(way.told.at(-1).end.rest_s <= 0.2);
  assert.throws(() => way.live.pictures(token, 2, grey(1)), { status: 410, more: { why: 'chosen' } });
});

test('without the word quick everything is as before', async t => {
  const way = openWay();
  t.after(() => way.live.close());
  const { token, lead_s } = await way.live.begin({ quick: 'yes' });
  assert.equal(lead_s, 0.8);
  way.live.pictures(token, 0, new Uint8Array(3 * SIZE));
  assert.deepEqual(way.told.map(message => Object.keys(message)[0]), ['live', 'ahead']);
  assert.equal(way.live.isQuick(), false);
});

test('the third flash of quick pictures is not shown, and forbidden in the middle of it they end', async t => {
  const strobe = (way, token, count) => {
    for (let number = 0; number < count; number++) {
      way.time += 1 / FPS;
      way.live.pictures(token, number, grey(number % 6 < 3 ? 255 : 0));
    }
  };
  const calm = openWay({ flashing: false });
  t.after(() => calm.live.close());
  const first = await calm.live.begin({ quick: true });
  assert.throws(() => strobe(calm, first.token, 60), { status: 410, more: { why: 'flashing' } });
  assert.ok(calm.told.length < 20);
  const { rest_s } = calm.told.at(-1).end;
  assert.equal(Math.round(10 * rest_s), 8, 'it rests before it fades: that would be one flash more');

  const way = openWay();
  t.after(() => way.live.close());
  const second = await way.live.begin({ quick: true });
  strobe(way, second.token, 60);
  way.flashing = false;
  way.live.calm();
  assert.equal(way.live.on(), false);
});

/** Sends thirty pictures a second that take `delay(number)` ms, null for one that is lost, and returns what was shown:
 * { number, late }, how long after it was made. */
function sentBy(t, delay, count = 600) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const STEP_MS = 1000 / FPS;
  const PAGE_AHEAD_S = 1234; // the clock of the page is another one
  let ms = 0;
  const seen = [];
  const steady = openSteady({
    clock: () => ms / 1000,
    show: number => seen.push({ number, late: ms - number * STEP_MS }),
  });
  for (let number = 0; number < count; number++) {
    const takes = delay(number);
    if (takes === null) continue;
    setTimeout(() => steady.take(number, PAGE_AHEAD_S + (number * STEP_MS) / 1000, number), number * STEP_MS + takes);
  }
  for (; ms < count * STEP_MS + 1000; ms++) t.mock.timers.tick(1);
  t.mock.timers.reset();
  return seen;
}
/** Between -1 and 1, the same every time. */
const uneven = number => Math.sin(number * number * 12.9);
const spreadOf = (seen, share) => {
  const late = seen.map(one => one.late).sort((a, b) => a - b);
  return late[Math.floor(share * (late.length - 1))] - late[Math.floor((1 - share) * (late.length - 1))];
};

test('at home a picture waits for nothing', t => {
  const seen = sentBy(t, number => 6 + 3 * uneven(number));
  assert.equal(seen.length, 600);
  assert.ok(seen.every(({ late }) => late <= 11), `${Math.max(...seen.map(one => one.late))} ms`);
});

test('by way of the internet they come unevenly and are shown evenly, the newest first of all', t => {
  // 60 to 180 ms; every thirtieth is lost, every fortieth half a second late.
  const delay = number => {
    if (number % 30 === 7) return null;
    return number % 40 === 11 ? 500 : 120 + 60 * uneven(number);
  };
  const seen = sentBy(t, delay).filter(({ number }) => number > 100);
  assert.ok(seen.every(({ number }, i) => !i || number > seen[i - 1].number), 'never an older one');
  assert.ok(seen.length > 430, `${seen.length} of 500`);
  assert.ok(seen.every(({ late }) => late < 260), 'none of those that were very late');
  assert.ok(spreadOf(seen, 0.9) < 25, `they are ${spreadOf(seen, 0.9).toFixed(0)} ms apart, and came 120 apart`);
});

test('the real tree gets as many pictures as its lights show, and a beat at once', async () => {
  const { openBand } = await import('../web/app/panels/music/band.js');
  for (const fps of [10, 20, 30]) {
    const sent = [];
    const band = openBand({
      rate: RATE,
      effect: MUSIC_EFFECTS[0],
      sensitivity: 0,
      mayFlash: () => true,
      treeFps: () => fps,
    });
    band.playOn({ layout: TREE, send: (bytes, time) => sent.push({ bytes, time }) });
    const sound = samplesOf(clicks({ bpm: 60 }), 10);
    for (let at = 0; at < sound.length; at += 512) band.hear(sound.subarray(at, at + 512));
    assert.ok(sent.every(({ bytes }) => bytes.length === SIZE));
    assert.ok(sent.length >= 10 * fps - 2 && sent.length <= 10 * (fps + 1), `${sent.length} in ten seconds at ${fps}`);
    for (const second of [4, 5, 6]) {
      assert.ok(sent.some(({ time }) => time > second && time < second + 0.025), `${fps}: the beat at second ${second}`);
    }
  }
});

test('a player shows it at once, and after a gap it blends in instead of jumping', () => {
  const player = openReceived();
  const under = [[0, 0, 0]];
  const one = value => ({ rgb: Buffer.from([value, value, value]).toString('base64'), eased: true });
  const seen = time => player.over(under, time)[0][0];
  // The way from the show to them is over after a while.
  let time = 10;
  for (; time < 12; time += 1 / FPS) player.add(one(100), time);
  assert.equal(seen(time), 100);
  player.add(one(180), time);
  assert.equal(seen(time), 180, 'a beat is not softened');
  // The Wi-Fi holds its breath for 0.3 s.
  time += 0.3;
  player.add(one(20), time);
  assert.equal(seen(time), 180);
  const middle = seen(time + 0.12);
  assert.ok(middle > 60 && middle < 140, `${middle}`);
  player.add(one(24), time + 0.13);
  assert.ok(seen(time + 0.14) < middle, 'what comes meanwhile goes on with it');
  assert.equal(seen(time + 0.26), 24);
  // Those of other programs are shown as they are.
  player.add({ ...one(200), eased: false }, time + 2);
  assert.equal(seen(time + 2), 200);
});
