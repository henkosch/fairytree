/* What listens to music, with sound that nobody has recorded; the effects that follow
 * it; and the way of their pictures to the lights, with made-up clocks. In a browser and on
 * lights: music.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RATE, ballad, clicks, noise, rain, rumble, samplesOf, silence, song, speech, throughPhone,
} from '../tools/lib/made-up-song.js';
import { openReceived } from '../player/received.js';
import { openLive } from '../server/live.js';
import { openSteady } from '../shared/steady.js';
import { onTree, placesOf, strings } from '../effects/engine/draw.js';
import { openCalming } from '../effects/engine/hearing/calming.js';
import { openHearing } from '../effects/engine/hearing/hearing.js';
import { MUSIC_EFFECTS, drawMusic, findMusicEffect } from '../effects/music/index.js';
import { openPitches } from '../effects/engine/hearing/pitches.js';
import { openSpectrum } from '../effects/engine/hearing/spectrum.js';
import { flashWatcher } from '../effects/engine/flashing.js';
import { EFFECTS } from '../effects/index.js';
import { LANGUAGES } from '../frontend/ui/i18n.js';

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

test('a cooker hood, a lorry and rain are no music, however deep they are', () => {
  const noises = {
    'mostly below 60 Hz': rumble({ hertz: 60 }),
    'mostly below 120 Hz': rumble({ hertz: 120 }),
    'the same, loud': rumble({ hertz: 120, level_db: -25 }),
    'mostly below 400 Hz': rumble({ hertz: 400 }),
    rain: rain({ level_db: -40 }),
  };
  for (const [name, sound] of Object.entries(noises)) {
    const { beats, average } = heardIn(sound, { seconds: 40, after: 10 });
    assert.ok(average.level < 0.13 && average.bass < 0.13, `${name}: ${average.level.toFixed(2)}`);
    const late = beats.filter(({ at }) => at > 10).length;
    assert.ok(late <= 3, `${name}: ${late} beats in half a minute`);
  }
});

test('deep and slow music is still heard, also beside a cooker hood', () => {
  const hood = rumble({ hertz: 120 });
  const quietSong = song({ bpm: 120, loud: 0.15 });
  const bassOnly = time => 0.3 * Math.sin(2 * Math.PI * 55 * time) * Math.exp(-(time % 0.5) / 0.15);
  const cases = [
    ['a ballad', ballad({ bpm: 70 }), 70, 0.8],
    ['four to the floor', song({ bpm: 174 }), 174, 0.85],
    ['nothing but bass', bassOnly, 120, 0.9],
    ['beside a hood', time => quietSong(time) + hood(time), 120, 0.75],
  ];
  for (const [name, sound, bpm, least] of cases) {
    const { beats } = heardIn(sound, { seconds: 16 });
    const beat_s = 60 / bpm;
    const strokes = Array.from({ length: 60 }, (_, i) => i)
      .filter(i => i * beat_s > 2 && i * beat_s < 15.9 && Math.floor(i / 4) % 8 !== 7)
      .map(i => i * beat_s);
    const found = strokes.filter(at => beats.some(beat => Math.abs(beat.at - at) < 0.06)).length;
    assert.ok(found >= least * strokes.length, `${name}: ${found} of ${strokes.length}`);
  }
});

test('it knows for how long there has been no music, and a hood is none', () => {
  const quietAfter = (sound, seconds) => listen(sound, seconds, () => {}).quiet_s;
  assert.ok(quietAfter(silence(), 30) > 29);
  assert.ok(quietAfter(rumble(), 40) > 25);
  for (const music of [song(), ballad(), song({ loud: 0.03 })]) assert.ok(quietAfter(music, 30) < 3);
  const stops = song();
  assert.ok(quietAfter(time => (time < 15 ? stops(time) : 0), 40) > 15);
});

test('what is no number is silence, and is forgotten again', () => {
  const hearing = openHearing({ rate: RATE });
  hearing.hear(new Float32Array(2000).fill(NaN));
  hearing.hear(Float32Array.of(Infinity, -Infinity));
  assert.equal(hearing.now().level, 0);
  hearing.hear(samplesOf(song(), 3));
  assert.ok(hearing.now().swell > 0.1);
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
  for (const language of Object.keys(LANGUAGES)) {
    const { effects } = (await import(`../shared/locales/${language}/music.js`)).default;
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
test('at 130 and at 174 beats a minute none of them counts as flashing', () => {
  const small = throughPhone(song({ bpm: 130 }));
  const sounds = { song: song({ bpm: 130 }), clicks: clicks({ bpm: 130 }), 'fast song': song({ bpm: 174 }), 'from a phone': small };
  for (const [name, sound] of Object.entries(sounds)) {
    for (const [id, score] of scoresOf(sound, 25)) assert.ok(score < 1, `${id}, ${name}: ${score.toFixed(2)}`);
  }
});

// The four parties: each is moved by something else in the music.
const PIECE_S = 512 / RATE;
/** What an effect gets at a second of music that is described by what is heard when: `heard(second)` says how loud its
 * parts are, `struck` lists the beats, each { at, strength, high }. As the ear does it, in pieces of a hundredth of a second. */
function soundAt(second, { heard = () => ({}), struck = [] }) {
  const pieceAt = piece => {
    const { level = 0.5, ...given } = piece < 0 ? { level: 0 } : heard(piece * PIECE_S);
    const parts = { bass: level, middle: level, treble: level, ...given };
    const bands = [parts.bass, parts.bass, ...Array(4).fill(parts.middle), parts.treble, parts.treble];
    const pitches = [parts.bass, ...Array(4).fill(parts.middle), parts.treble];
    return { level, bands, pitches, swell: level, flow: 0.5 * Math.max(0, piece) * PIECE_S, ...parts };
  };
  const now = Math.floor(second / PIECE_S);
  const beats = struck
    .map(({ at, strength = 1, high = 0.5 }, i) => ({ number: i + 1, age: now * PIECE_S - at, strength, high }))
    .filter(({ age }) => age >= 0 && age < 8);
  return { ...pieceAt(now), beats, ago: seconds => pieceAt(now - Math.round(seconds / PIECE_S)) };
}
const drawnAt = (id, second, music) => drawMusic(findMusicEffect(id), second, soundAt(second, music)).flat();
const brightness = colour => Math.max(...colour);
const LEDS = strings().flat();

test('the columns of the equalizer are as high as it is loud, and sink more slowly than the music', () => {
  const highest = (second, music) =>
    Math.max(...drawnAt('equalizer', second, music).map((colour, i) => (brightness(colour) > 40 ? LEDS[i].height : 0)));
  const stops = { heard: second => (second < 5 ? { level: 1 } : { level: 0, swell: 1 }) };
  assert.ok(highest(4.9, stops) > 0.8);
  assert.ok(highest(5.3, stops) > 0.6, 'the caps still hang there');
  assert.ok(highest(6.5, stops) < 0.55);
  // The bass alone lifts the columns of the bass alone, and they are red; those of the treble are violet.
  const warm = ([red, , blue]) => red > 3 * blue;
  const isInHead = ({ height }) => height > 0.6 && height < 0.86; // below the cap
  const highOf = heard => drawnAt('equalizer', 5, { heard }).filter((colour, i) => isInHead(LEDS[i]) && brightness(colour) > 30);
  const deep = highOf(() => ({ bass: 1, middle: 0, treble: 0 }));
  const treble = highOf(() => ({ bass: 0, middle: 0, treble: 1 }));
  for (const lit of [deep, treble]) assert.ok(lit.length > 2 && lit.length < 0.4 * LEDS.filter(isInHead).length, `${lit.length}`);
  assert.ok(deep.every(warm) && !treble.some(warm));
});

test('music without bass has all the places of the pitches, in the same order, and they come and go softly', () => {
  /** How loud each of the places is on average, and the most that one changes while nothing but the shares do. */
  const placesOfSong = sound => {
    const sums = Array(6).fill(0);
    listen(sound, 24, ({ pitches }, time) => time > 14 && pitches.forEach((loud, i) => (sums[i] += loud / 300)));
    return sums;
  };
  const small = placesOfSong(throughPhone(ballad({ bpm: 80 })));
  assert.ok(Math.min(...small) > 0.08, `${small}`);
  // One tone after the other, the deepest first: so are the places in which they are loudest.
  const tones = [400, 1000, 2500, 6000];
  const loudest = [];
  const softly = time => Math.sin(2 * Math.PI * time) ** 2;
  const melody = time => 0.3 * softly(time) * Math.sin(2 * Math.PI * tones[Math.floor(2 * time) % 4] * time);
  listen(melody, 30, ({ pitches }, time) => {
    if (time > 27 && time % 0.5 > 0.25 && time % 0.5 < 0.3) loudest.push([Math.floor(2 * time) % 4, pitches.indexOf(Math.max(...pitches))]);
  });
  const places = tones.map((_, i) => loudest.find(([tone]) => tone === i)[1]);
  assert.deepEqual(places, places.toSorted());
  assert.ok(new Set(places).size === 4 && places[0] === 0, `${places}`);
});

test('the places of the pitches glide when other ones are heard', () => {
  const pitches = openPitches(16, 6);
  const levels = Array.from({ length: 16 }, (_, i) => (i % 5) / 5);
  let before = pitches.spread(levels);
  const first = before;
  for (let i = 0; i < 3000; i++) {
    pitches.learn(levels.map((_, band) => (band < 6 ? 0 : 0.9)), 0.01);
    const now = pitches.spread(levels);
    now.forEach((loud, place) => assert.ok(Math.abs(loud - before[place]) < 0.03));
    before = now;
  }
  assert.notDeepEqual(first, before);
});

test('the bass drop bursts after a time without bass, and only then', () => {
  const drums = [1, 1.5, 2, 2.5, 3, 3.5, 4, 8, 8.5, 9, 9.5, 10].map(at => ({ at }));
  const music = {
    struck: drums,
    heard: second => ({ level: 0.6, bass: drums.some(({ at }) => second >= at && second < at + 0.2) ? 1 : 0.1 + 0.3 * (second < 4 || second > 8) }),
  };
  const isGold = ([red, green, blue]) => red > 150 && green > 0.6 * red && blue < 0.85 * red;
  const golden = second => drawnAt('bass_drop', second, music).filter(isGold).length;
  assert.ok(golden(8.4) > 20, `the drop: ${golden(8.4)}`);
  for (const second of [2.4, 3.4, 6, 7.5]) assert.equal(golden(second), 0, `at ${second}`);
  assert.ok(lightOf([drawnAt('bass_drop', 7, music)]) > 5, 'before it the rings climb');
});

test('at a beat the spots of the mirror ball are somewhere else', () => {
  const music = { struck: [{ at: 2 }, { at: 4 }] };
  const brightOf = second => {
    const lights = drawnAt('disco', second, music).map(brightness);
    return new Set(lights.keys().filter(i => lights[i] > 0.6 * Math.max(...lights)));
  };
  const shared = (one, other) => [...one].filter(i => other.has(i)).length / one.size;
  const glides = shared(brightOf(3.8), brightOf(3.9));
  const jumps = shared(brightOf(3.9), brightOf(4.15));
  assert.ok(glides > 0.6 && jumps < 0.35, `between the beats ${glides}, at a beat ${jumps}`);
});

test('when it gets loud the planes of light are level, otherwise they are not', () => {
  const music = { heard: second => ({ level: second < 6 ? 0.25 : 0.9 }) };
  /** How much neighbours in height differ: nothing if all planes are level. */
  const uneven = second => {
    const lights = drawnAt('swinging_planes', second, music).map(brightness);
    const inOrder = [...lights.keys()].sort((a, b) => LEDS[a].z - LEDS[b].z).map(i => lights[i]);
    return inOrder.slice(1).reduce((sum, light, i) => sum + Math.abs(light - inOrder[i]), 0) / lightOf([inOrder.map(light => [light])]);
  };
  assert.ok(uneven(7.5) < 0.4 * uneven(5), `${uneven(7.5)} ${uneven(5)}`);
});

test('while the music only flows, no light of the parties trembles', () => {
  const music = { heard: () => ({ level: 0.5 }) };
  for (const id of ['equalizer', 'bass_drop', 'disco', 'swinging_planes']) {
    const pictures = Array.from({ length: 6 * FPS }, (_, i) => drawnAt(id, 20 + i / FPS, music));
    const steps = pictures.slice(1).map((picture, f) => picture.map((colour, i) => brightness(colour) - brightness(pictures[f][i])));
    const turns = (one, next) => Math.abs(one) >= 8 && Math.abs(next) >= 8 && one * next < 0;
    const trembling = LEDS.filter((_, i) => steps.some((step, f) => f > 1 && turns(steps[f - 2][i], steps[f - 1][i]) && turns(steps[f - 1][i], step[i])));
    assert.equal(trembling.length, 0, id);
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

/** The worst score of the flashing rule in what the players were told, and how bright it got. */
function lookBack(told) {
  const watch = flashWatcher(placesOf(TREE));
  const coloursIn = bytes => Array.from({ length: bytes.length / 3 }, (_, i) => bytes.slice(3 * i, 3 * i + 3));
  let worst = 0;
  let brightest = 0;
  for (const { now, at } of told) {
    const picture = now.map(([bytes]) => coloursIn(bytes));
    worst = Math.max(worst, watch(picture, at * FPS).score);
    brightest = Math.max(brightest, lightOf(picture));
  }
  return { worst, brightest };
}
/** Sends these pictures, thirty a second; `isLost(number)` says which never arrive. */
function sendAll(way, token, pictureOf, count, isLost = () => false) {
  const told = [];
  for (let number = 0; number < count; number++) {
    way.time += 1 / FPS;
    if (isLost(number)) continue;
    const before = way.told.length;
    way.live.pictures(token, number, pictureOf(number));
    for (const message of way.told.slice(before)) if (message.now) told.push({ ...message, at: way.time });
  }
  return told;
}

test('where nothing may flash the server makes quick pictures soft, and a gap on the way does not end them', async t => {
  const strobe = number => grey(number % 6 < 3 ? 255 : 0);
  const steadily = () => grey(255);
  const isInGap = number => number > 20 && number < 80; // two seconds
  for (const [pictureOf, isLost] of [[strobe], [steadily, isInGap], [strobe, isInGap]]) {
    const way = openWay({ flashing: false });
    t.after(() => way.live.close());
    const { token } = await way.live.begin({ quick: true });
    const told = sendAll(way, token, pictureOf, 240, isLost);
    assert.equal(way.live.on(), true, 'it goes on');
    const { worst, brightest } = lookBack(told);
    assert.ok(worst < 1, `${worst}`);
    assert.ok(brightest > 5, 'and is seen');
  }
});

test('flashing that is forbidden in the middle of it ends what flashes, and softens what does not', async t => {
  const wild = openWay();
  t.after(() => wild.live.close());
  sendAll(wild, (await wild.live.begin({ quick: true })).token, number => grey(number % 6 < 3 ? 255 : 0), 60);
  wild.flashing = false;
  wild.live.calm();
  assert.equal(wild.live.on(), false);

  const mild = openWay();
  t.after(() => mild.live.close());
  const { token } = await mild.live.begin({ quick: true });
  mild.live.pictures(token, 0, grey(200));
  mild.flashing = false;
  mild.live.calm();
  mild.time += 1 / FPS;
  mild.live.pictures(token, 1, grey(200));
  assert.equal(mild.told.at(-1).now[0][0][0], 200, 'it goes on from what is seen, and not from the dark');
});

test('a number far ahead is refused, and whoever only repeats old pictures has fallen silent', async t => {
  const way = openWay();
  t.after(() => way.live.close());
  const { token } = await way.live.begin({ quick: true });
  assert.throws(() => way.live.pictures(token, 1e9, grey(9)), { status: 400 });
  way.live.pictures(token, 0, grey(9));
  assert.throws(() => way.live.pictures(token, 5000, grey(9)), { status: 400 });
  way.time += 1;
  way.live.pictures(token, 1, grey(9));
  way.time += 2.9;
  way.live.pictures(token, 0, grey(9));
  way.time += 0.2;
  await new Promise(done => setTimeout(done, 600)); // it looks twice a second
  assert.equal(way.live.on(), false);
  assert.throws(() => way.live.pictures(token, 2, grey(9)), { status: 410, more: { why: 'silent' } });
});

test('of far too many pictures sixty a second are shown, and the last one always', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let ms = 0;
  const seen = [];
  const steady = openSteady({ clock: () => ms / 1000, show: number => seen.push(number) });
  for (; ms < 2000; ms++) {
    steady.take(ms, undefined, ms);
    t.mock.timers.tick(1);
  }
  for (; ms < 2100; ms++) t.mock.timers.tick(1);
  assert.ok(seen.length > 110 && seen.length <= 170, `${seen.length} in two seconds`);
  assert.equal(seen.at(-1), 1999);
});

test('no picture waits longer than it should, whatever the clock of the page says', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let ms = 0;
  const seen = [];
  const steady = openSteady({ clock: () => ms / 1000, show: number => seen.push(number) });
  const go = until => {
    for (; ms < until; ms++) t.mock.timers.tick(1);
  };
  for (let number = 0; number < 30; number++) {
    steady.take(number, number / 30, number);
    go(33 * (number + 1));
  }
  steady.take(30, 500, 30); // its clock has jumped ahead by minutes
  go(ms + 160);
  assert.equal(seen.at(-1), 30);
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
  const { openBand } = await import('../frontend/panels/music/band.js');
  for (const fps of [10, 20, 30]) {
    const sent = [];
    const band = openBand({
      rate: RATE,
      effect: MUSIC_EFFECTS[0],
      sensitivity: 0,
      mayFlash: () => true,
      treeFps: () => fps,
      quiet: () => assert.fail('there is music'),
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

test('after three minutes without music it is over', async () => {
  const { openBand } = await import('../frontend/panels/music/band.js');
  let ended = 0;
  const band = openBand({
    rate: RATE,
    effect: MUSIC_EFFECTS[0],
    sensitivity: 0,
    mayFlash: () => true,
    treeFps: () => 10,
    quiet: () => ended++,
  });
  band.hear(samplesOf(song(), 5));
  const second = new Float32Array(RATE);
  for (let i = 0; i < 175; i++) band.hear(second);
  assert.equal(ended, 0);
  for (let i = 0; i < 20; i++) band.hear(second);
  assert.ok(ended > 0);
});

// ----------------------------------------------------------- the microphone
/** A browser whose sound starts when `starts` says so; `log` is what became of its microphone. */
function pretendBrowser(t, { starts = Promise.resolve(), allowed = Promise.resolve() } = {}) {
  const log = { stopped: 0, closed: 0 };
  const track = { stop: () => log.stopped++ };
  const before = ['navigator', 'AudioContext', 'AudioWorkletNode'].map(name => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]);
  t.after(() => {
    for (const [name, was] of before) {
      if (was) Object.defineProperty(globalThis, name, was);
      else delete globalThis[name];
    }
  });
  const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true });
  put('navigator', { mediaDevices: { getUserMedia: () => allowed.then(() => ({ getTracks: () => [track] })) } });
  put(
    'AudioContext',
    class {
      audioWorklet = { addModule: () => starts };
      sampleRate = RATE;
      destination = {};
      resume = async () => {};
      close = async () => log.closed++;
      createMediaStreamSource = () => ({ connect() {} });
    },
  );
  put(
    'AudioWorkletNode',
    class {
      port = {};
      connect() {}
    },
  );
  return log;
}
const forever = new Promise(() => {});
const { openMicrophone } = await import('../frontend/panels/music/microphone.js');
const soon = () => new Promise(done => setImmediate(done));

test('whoever stops while the sound is still starting gets the microphone back at once', async t => {
  const log = pretendBrowser(t, { starts: forever });
  const ending = new AbortController();
  const opening = openMicrophone({ start: () => () => {}, lost() {}, signal: ending.signal });
  const over = assert.rejects(opening);
  await soon();
  assert.equal(log.stopped, 0);
  ending.abort();
  assert.deepEqual(log, { stopped: 1, closed: 1 });
  await over;
});

test('whoever stops before the person has said yes does not listen afterwards', async t => {
  let allow;
  const log = pretendBrowser(t, { allowed: new Promise(done => (allow = done)) });
  const ending = new AbortController();
  const over = assert.rejects(
    openMicrophone({ start: () => assert.fail('nobody listens'), lost() {}, signal: ending.signal }),
  );
  ending.abort();
  allow();
  await over;
  assert.equal(log.stopped, 1);
});

test('a sound that never starts is given up, and one that listens is let go at the end', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stuck = pretendBrowser(t, { starts: forever });
  const opening = openMicrophone({ start: () => () => {}, lost() {}, signal: new AbortController().signal });
  const over = assert.rejects(opening, { why: 'slow' });
  await soon();
  t.mock.timers.tick(10000);
  await over;
  assert.deepEqual(stuck, { stopped: 1, closed: 1 });

  const good = pretendBrowser(t);
  const ending = new AbortController();
  await openMicrophone({ start: () => () => {}, lost() {}, signal: ending.signal });
  t.mock.timers.tick(20000);
  assert.deepEqual(good, { stopped: 0, closed: 0 });
  ending.abort();
  assert.deepEqual(good, { stopped: 1, closed: 1 });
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
