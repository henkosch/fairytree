/* What listens to music, with sound that nobody has recorded, and the effects that move to
 * it. The way of the sound to the lights: sound.test.js; in a browser and on lights:
 * music.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RATE, ballad, carol, clicks, inRoom, noise, rain, rumble, samplesOf, silence, song, speech, throughPhone,
} from '../tools/lib/made-up-song.js';
import { openExternalPictures } from '../player/string/external-pictures.js';
import { openJitterBuffer } from '../shared/jitter-buffer.js';
import { drawer, onTree, strings } from '../effects/engine/draw.js';
import { openCalming } from '../effects/engine/hearing/calming.js';
import { openHeard } from '../effects/engine/hearing/heard.js';
import { SONG_S } from '../effects/engine/hearing/rhythm.js';
import { openToSound } from '../effects/engine/hearing/to-sound.js';
import { openPageEar } from '../effects/engine/hearing/page-ear.js';
import { openPitches } from '../effects/engine/hearing/pitches.js';
import { openSpectrum } from '../effects/engine/hearing/spectrum.js';
import { flashWatcher } from '../effects/engine/flashing.js';
import { EFFECTS } from '../effects/index.js';
import livingRoom from '../shared/trees/living_room.js';
import { FLASHING, readRecord } from '../tools/lib/fingerprints.js';
import { treeOf } from '../tools/lib/measure.js';

const FPS = 30;
const TO_SOUND = EFFECTS.filter(effect => effect.sound);
/** A picture of the tree in use: for each string its colours. */
const drawTo = (sound, effect, time) => strings().map((_, i) => drawer(effect, {}, i + 1)(time, sound));
const named = id => EFFECTS.find(effect => effect.id === id);
/** Hears `seconds` of a sound and calls look(sound of this moment, seconds, hearing) thirty times a second. */
function listen(sound, seconds, look, { sensitivity = 0, rate = RATE } = {}) {
  const hearing = openPageEar({ rate });
  hearing.setSensitivity(sensitivity);
  for (let picture = 0; picture < seconds * FPS; picture++) {
    hearing.hear(samplesOf(sound, 1 / FPS, picture / FPS));
    look(hearing.now(), hearing.time, hearing);
  }
  return hearing;
}
/** The moments of the beats that were heard, and the average of a level after the first seconds, without what is made up
 * in silence. */
function heardIn(sound, { seconds = 20, after = 8, ...how } = {}) {
  const beats = [];
  const sums = { level: 0, inSong: 0, treble: 0 };
  let looks = 0;
  let counted = 0;
  listen(
    sound,
    seconds,
    (now, time, hearing) => {
      if (hearing.counted > counted) beats.push({ ...now.beats.at(-1), at: time - now.beats.at(-1).age });
      counted = hearing.counted;
      if (time < after) return;
      looks++;
      sums.level += hearing.loudness;
      sums.inSong += now.level;
      sums.treble += now.treble;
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
    const { level, inSong } = average;
    assert.ok(level > 0.2 && inSong > 0.2 && inSong < 0.7, `${name}: ${level.toFixed(2)}, ${inSong.toFixed(2)}`);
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
    assert.ok(average.level < 0.25, `${name}: ${average.level.toFixed(2)}`);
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
  const hearing = openPageEar({ rate: RATE });
  hearing.hear(new Float32Array(2000).fill(NaN));
  hearing.hear(Float32Array.of(Infinity, -Infinity));
  assert.equal(hearing.loudness, 0);
  hearing.hear(samplesOf(song(), 3));
  assert.ok(hearing.now().swell > 0.1);
});

test('somebody who talks makes no more beats than syllables, and no sound breaks anything', () => {
  const { beats, average } = heardIn(speech());
  assert.ok(beats.length < 4.5 * 20, `${beats.length}`);
  assert.ok(average.treble < 0.35, 'a voice is not high');
  const wild = time => (Math.sin(1e5 * time * time) > 0 ? 1 : -1);
  listen(wild, 5, ({ level, bass, middle, treble, swell, flow }) => {
    for (const value of [level, bass, middle, treble, swell]) assert.ok(value >= 0 && value <= 1);
    assert.ok(Number.isFinite(flow));
  });
});

test('the sensitivity decides by how much something has to stand out of the room', () => {
  const loudAt = sensitivity => heardIn(inRoom(carol({ loud: 0.006 })), { sensitivity }).average.level;
  const [low, usual, high] = [-1, 0, 1].map(loudAt);
  assert.ok(low < usual - 0.08 && usual < high - 0.08, `${low} ${usual} ${high}`);
});

test('what was heard a moment ago can be asked for, and in silence something soft goes on', () => {
  const stops = time => (time < 5 ? song()(time) : 0);
  const heard = [];
  listen(stops, 15, now => heard.push(now));
  const last = heard.at(-1);
  assert.equal(last.ago(7).level, 0, 'longer ago than it remembers');
  assert.ok(heard[5 * FPS].ago(1).level > 0);
  assert.ok(heard.every((now, i) => !i || now.flow >= heard[i - 1].flow), 'it never goes back');
  const quiet = heard.slice(8 * FPS);
  assert.ok(quiet.every(({ level }) => level > 0.08 && level < 0.35));
  assert.ok(quiet.at(-1).beats.at(-1).number > quiet[0].beats.at(-1).number, 'and a soft stroke now and then');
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

test('they draw every LED of any tree, never brighter than it can be, and the same twice', () => {
  for (const layout of TREES) {
    const sizes = layout.strings.map(({ points }) => points.length);
    onTree(layout, () => {
      listen(song({ bpm: 130 }), 6, (now, time) => {
        for (const effect of TO_SOUND) {
          const picture = drawTo(now, effect, time);
          assert.deepEqual(picture.map(string => string.length), sizes, effect.id);
          const isGood = value => Number.isInteger(value) && value >= 0 && value <= 255;
          assert.ok(picture.flat(2).every(isGood), effect.id);
        }
      });
    });
  }
  const hearing = listen(song(), 6, () => {});
  for (const effect of TO_SOUND) {
    assert.deepEqual(drawTo(hearing.now(), effect, 6), drawTo(hearing.now(), effect, 6), effect.id);
  }
});

const lightOf = picture => {
  const all = picture.flat();
  return all.reduce((sum, colour) => sum + Math.max(...colour), 0) / all.length;
};

test('they are dim in silence, and few lights are bright', () => {
  const stops = time => (time < 10 ? song()(time) : 0);
  const seen = TO_SOUND.map(effect => ({ effect, lights: [], bright: [] }));
  listen(stops, 20, (now, time) => {
    for (const { effect, lights, bright } of seen) {
      const picture = drawTo(now, effect, time);
      lights.push(lightOf(picture));
      bright.push(picture.flat().filter(colour => Math.max(...colour) > 170).length / picture.flat().length);
    }
  });
  for (const { effect, lights, bright } of seen) {
    const music = lights.slice(5 * FPS, 10 * FPS);
    assert.ok(Math.max(...music) > 15 && Math.max(...music) < 130, `${effect.id}: ${Math.max(...music)}`);
    assert.ok(Math.max(...bright) < 0.35, `${effect.id}: ${Math.max(...bright)}`);
    const quiet = lights.slice(15 * FPS);
    const average = list => list.reduce((sum, light) => sum + light, 0) / list.length;
    assert.ok(average(quiet) < 1.1 * average(music), `${effect.id} is no brighter when nothing is heard`);
  }
});

const SONGS = {
  song: song({ bpm: 130 }), clicks: clicks({ bpm: 130 }), 'fast song': song({ bpm: 174 }),
  'from a phone': throughPhone(song({ bpm: 130 })),
};
test('those that flash to a song carry the mark that says so, and none that is far from it', () => {
  const worst = Object.fromEntries(TO_SOUND.map(({ id }) => [id, readRecord(FLASHING)[id].score]));
  for (const sound of Object.values(SONGS)) {
    const watched = TO_SOUND.map(effect => ({ effect, watch: flashWatcher(strings()) }));
    listen(sound, 25, (now, time) => {
      for (const { effect, watch } of watched) {
        worst[effect.id] = Math.max(worst[effect.id], watch(drawTo(now, effect, time), time * FPS).score);
      }
    });
  }
  // What comes near the limit may flash to another song, so the mark is right there, too.
  const isRight = ({ id, flashes }) => (flashes ? worst[id] > 0.7 : worst[id] < 1);
  for (const effect of TO_SOUND) assert.ok(isRight(effect), `${effect.id}: ${worst[effect.id].toFixed(2)}`);
});

/** What is seen of the effects where nothing may flash, to what is heard or to the made-up rhythm: the worst score of
 * the flashing rule for each, and how bright one of its lights gets. */
function calmedScores(seconds, heard = openHeard()) {
  return TO_SOUND.map(effect => {
    const drawers = strings().map((_, s) => drawer(effect, {}, s + 1));
    const which = [...strings().keys()];
    const pictures = openToSound({
      heard, which, mayFlash: () => false, draw: (second, some, sound) => some.map(s => drawers[s](second, sound)),
    });
    const watch = flashWatcher(strings());
    let worst = 0;
    let brightest = 0;
    for (let i = 0; i < seconds * FPS; i++) {
      const picture = pictures(i / FPS, i / FPS);
      worst = Math.max(worst, watch(picture, i).score);
      if (i % 5 === 0) brightest = Math.max(brightest, ...picture.flat(2));
    }
    return { id: effect.id, worst, brightest };
  });
}
/** All that is heard of a song. */
function heardOf(sound, seconds) {
  const heard = openHeard();
  listen(sound, seconds, (_, __, hearing) => heard.add([hearing.piece]));
  return heard;
}
for (const [size, layout] of [['our own tree', livingRoom], ['a small one', treeOf('1x50')]]) {
  test(`where nothing may flash none of them does, on ${size}, to the made-up rhythm and to songs`, () => {
    onTree(layout, () => {
      const seen = { 'the rhythm': calmedScores(SONG_S) };
      for (const name of ['song', 'fast song']) seen[name] = calmedScores(20, heardOf(SONGS[name], 20));
      for (const [name, scores] of Object.entries(seen)) {
        for (const { id, worst, brightest } of scores) {
          assert.ok(worst < 1, `${id}, ${name}: ${worst.toFixed(2)}`);
          assert.ok(brightest > 40, `${id}, ${name}, is still there: ${brightest}`);
        }
      }
    });
  });
}

// The four parties: each is moved by something else in the music.
const PIECE_S = 512 / RATE;
/** What an effect gets at a second of music that is described by what is heard when: `heard(second)` says how loud its
 * parts are, `struck` lists the beats, each { at, strength, high }. As the ear does it, in pieces of a hundredth of a second. */
function soundAt(second, { heard = () => ({}), struck = [] }) {
  const pieceAt = piece => {
    const { level = 0.5, ...given } = piece < 0 ? { level: 0 } : heard(piece * PIECE_S);
    const parts = { bass: level, middle: level, treble: level, ...given };
    const pitches = [parts.bass, ...Array(4).fill(parts.middle), parts.treble];
    return { level, pitches, swell: level, flow: 0.5 * Math.max(0, piece) * PIECE_S, ...parts };
  };
  const now = Math.floor(second / PIECE_S);
  const beats = struck
    .map(({ at, strength = 1, high = 0.5 }, i) => ({ number: i + 1, age: now * PIECE_S - at, strength, high }))
    .filter(({ age }) => age >= 0 && age < 8);
  const beat = Math.max(0, ...beats.map(({ age, strength }) => strength * Math.exp(-age / 0.25)));
  return { ...pieceAt(now), beat, beats, ago: seconds => pieceAt(now - Math.round(seconds / PIECE_S)) };
}
const drawnAt = (id, second, music) => drawTo(soundAt(second, music), named(id), second).flat();
const brightness = colour => Math.max(...colour);
const LEDS = strings().flat();

test('the columns of the equalizer are as high as it is loud, and sink more slowly than the music', () => {
  const highest = (second, music) =>
    Math.max(...drawnAt('equalizer_music', second, music).map((colour, i) => (brightness(colour) > 40 ? LEDS[i].height : 0)));
  const stops = { heard: second => (second < 5 ? { level: 1 } : { level: 0, swell: 1 }) };
  assert.ok(highest(4.9, stops) > 0.8);
  assert.ok(highest(5.3, stops) > 0.6, 'the caps still hang there');
  assert.ok(highest(6.5, stops) < 0.55);
  // The bass alone lifts the columns of the bass alone, and they are red; those of the treble are violet.
  const warm = ([red, , blue]) => red > 3 * blue;
  const isInHead = ({ height }) => height > 0.6 && height < 0.86; // below the cap
  const highOf = heard => drawnAt('equalizer_music', 5, { heard }).filter((colour, i) => isInHead(LEDS[i]) && brightness(colour) > 30);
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
    if (time > 27 && time % 0.5 > 0.25 && time % 0.5 < 0.3) loudest.push([Math.floor(2 * time) % 4, pitches.findIndex(loud => loud > 0.85 * Math.max(...pitches))]);
  });
  const places = tones.map((_, i) => loudest.find(([tone]) => tone === i)[1]);
  assert.deepEqual(places, places.toSorted());
  assert.ok(new Set(places).size === 4 && places[0] <= 1, `${places}`);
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
  const golden = second => drawnAt('bass_drop_music', second, music).filter(isGold).length;
  assert.ok(golden(8.4) > 20, `the drop: ${golden(8.4)}`);
  for (const second of [2.4, 3.4, 6, 7.5]) assert.equal(golden(second), 0, `at ${second}`);
  assert.ok(lightOf([drawnAt('bass_drop_music', 7, music)]) > 5, 'before it the rings climb');
});

test('at a beat the spots of the mirror ball are somewhere else', () => {
  const music = { struck: [{ at: 2 }, { at: 4 }] };
  const brightOf = second => {
    const lights = drawnAt('disco_music', second, music).map(brightness);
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
  for (const id of ['equalizer_music', 'bass_drop_music', 'disco_music', 'swinging_planes']) {
    const pictures = Array.from({ length: 6 * FPS }, (_, i) => drawnAt(id, 20 + i / FPS, music));
    const steps = pictures.slice(1).map((picture, f) => picture.map((colour, i) => brightness(colour) - brightness(pictures[f][i])));
    const turns = (one, next) => Math.abs(one) >= 8 && Math.abs(next) >= 8 && one * next < 0;
    const trembling = LEDS.filter((_, i) => steps.some((step, f) => f > 1 && turns(steps[f - 2][i], steps[f - 1][i]) && turns(steps[f - 1][i], step[i])));
    assert.equal(trembling.length, 0, id);
  }
});

test('when the pictures step back in time they stay soft, and no colour leaves its range', () => {
  const all = colour => strings().map(string => string.map(() => colour));
  const calm = openCalming(strings());
  const watch = flashWatcher(strings());
  const lights = [];
  // One picture back now and then, as when a player catches up; and once a minute back.
  const moments = Array.from({ length: 300 }, (_, i) => (i < 200 ? i : i - 60 * FPS) / FPS - (i % 7 === 3 ? 2 / FPS : 0));
  moments.forEach((moment, i) => {
    const picture = calm(all(i % 20 < 10 ? [255, 255, 255] : [0, 0, 0]), moment);
    assert.ok(picture.flat(2).every(value => Number.isInteger(value) && value >= 0 && value <= 255), `at ${moment}`);
    assert.ok(watch(picture, i).score < 1, `at ${moment}`);
    lights.push(lightOf(picture));
  });
  assert.ok(Math.max(...lights.slice(250)) > 5, 'and it goes on');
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
});

// ------------------------------------------------- pictures of other light programs, made even
test('of far too many pictures sixty a second are shown, and the last one always', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let ms = 0;
  const seen = [];
  const steady = openJitterBuffer({ clock: () => ms / 1000, show: number => seen.push(number) });
  for (; ms < 2000; ms++) {
    steady.take(ms, ms / 1000, ms);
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
  const steady = openJitterBuffer({ clock: () => ms / 1000, show: number => seen.push(number) });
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
  const steady = openJitterBuffer({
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
  const player = openExternalPictures();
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
