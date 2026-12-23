/* What the lights need to know of this moment, from how strong the sound is in each
 * band of pitches: how loud it is, in the measure of this room; the same for the
 * deep, the middle and the high notes; and the beats. Where the bands come from is
 * all the same here: the page works them out of the samples of its microphone
 * (hearing.js), and a microphone device sends them finished (values.js).
 *
 * What an effect gets (docs/contracts/music.md):
 *
 *   level, bass, middle, treble   0..1, 0 is silence, 1 as loud as it gets here just now
 *   swell      the same as level, but slow: it goes with the song, not with the beat
 *   flow       seconds that count only as much as it is loud: for what moves with the music
 *   beats      those of the last seconds, the oldest first: { number, age, strength, high }
 *   ago(s)     { level, bass, middle, treble, swell, flow } of so many seconds ago
 */
import { openBeats } from './beats.js';
import { openRestlessness } from './restlessness.js';
import { isRhythm } from './rhythm.js';

/** From which strength on they count, in dB below as loud as can be, unless somebody knows better. High notes are always
 * weaker than deep ones. */
const USUAL_QUIET_DB = { level: -54, bass: -56, middle: -58, treble: -68 };
const PARTS = Object.keys(USUAL_QUIET_DB);
/** Halfway to its ends the slider for the sensitivity moves that by so much. */
const SENSITIVITY_DB = 20;

const SOFTER_S = 0.13; // so slowly a level sinks: what the lights show has to glide
const SWELLS_S = 0.25;
const CALMS_S = 1.4;
const REMEMBERS_S = 5;
const BEATS_KEPT_S = 8;
const RHYTHM_S = 12; // so many of the last seconds are looked at for a rhythm
const HEARD = 0.05; // what is softer strikes nothing

/** There is music as long as the song is so loud, or there are so many beats in so many seconds. */
const MUSIC = { swell: 0.35, beats: 5, seconds: 10 };

const SILENCE = { level: 0, bass: 0, middle: 0, treble: 0, swell: 0, flow: 0 };

/** How loud something is from 0 to 1, in the measure of the last seconds: a scale that follows the loudest and
 * the quietest. A sound that never changes, such as a fan or a cooker hood, is taken for the quiet of this room after a
 * while: it only counts what stands out of its own restlessness. */
function openScale(quiet_db, apart) {
  const NARROWEST_DB = 6; // less than that between quiet and loud is no music
  const SINKS_DB = 2.5; // a second, after something louder
  const RISES_S = 8; // so slowly the quiet comes up to what never gets quieter
  const EDGE = 2.2; // times its restlessness, noise is hardly ever louder than on average
  const LEARNS_S = 1.5; // at the beginning much faster: nothing is known of the room yet
  let low = -200;
  let high = -200;
  let heard = -200;
  let since_s = 0;
  const restlessnessOf = openRestlessness(apart);
  return (db, lasts_s, shift_db) => {
    const quiet = quiet_db - shift_db;
    const towards = seconds => 1 - Math.exp(-lasts_s / seconds);
    // The least pieces of noise are of all strengths; only what lasts a little says how quiet it is.
    heard += (db - heard) * towards(0.08);
    since_s = db > quiet ? since_s + lasts_s : 0;
    const follows_s = heard < low ? 0.1 : Math.min(RISES_S, LEARNS_S + since_s);
    low = Math.max(quiet, low + (heard - low) * towards(follows_s));
    high = db > high ? high + (db - high) * towards(0.04) : high - SINKS_DB * lasts_s;
    const edge = low + EDGE * restlessnessOf(db, lasts_s);
    high = Math.max(high, edge + NARROWEST_DB);
    return Math.min(1, Math.max(0, (db - edge) / (high - edge)));
  };
}

/** The latest entry of a list in the order of `time` that is not after this moment. */
function entryAt(entries, moment) {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const half = (low + high) >> 1;
    if (entries[half].time <= moment) low = half + 1;
    else high = half;
  }
  return entries[low - 1];
}

/** `bands` are those in which the beats are looked for: { isDeep, counts } for each (beats.js). `apart` says how many
 * pieces of sound one has to go back until they have nothing in common any more. `quiet_db` is from which strength on
 * { level, bass, middle, treble } count, and `least_db` what makes a beat (beats.js). */
export function openMoments({ bands, apart, quiet_db = USUAL_QUIET_DB, least_db }) {
  const scales = PARTS.map(part => ({ scale: openScale(quiet_db[part], apart), shown: 0 }));
  const beats = openBeats({ bands, apart, least_db });
  let past = []; // { time, sound } after each piece, the latest last
  let time = 0;
  let shift_db = 0;
  let sound = SILENCE;
  let musicAt = 0; // the second at which there was music for the last time
  let stirredAt = -Infinity; // and at which anything stood out of the quiet

  const isMusic = () =>
    sound.swell > MUSIC.swell || beats.since(time - MUSIC.seconds, time).length >= MUSIC.beats;
  /** How loud a part is now, 0 to 1. */
  function levelOf(one, db, lasts_s) {
    one.shown = Math.max(one.scale(db, lasts_s, shift_db), one.shown * Math.exp(-lasts_s / SOFTER_S));
    return one.shown;
  }

  return {
    /** A piece of sound that lasts so long: `parts_db` how strong it is in dB, { level, bass, middle, treble }, and
     * `bands_db` each of the bands. */
    hear({ parts_db, bands_db, lasts_s }) {
      time += lasts_s;
      const [level, bass, middle, treble] = scales.map((one, i) => levelOf(one, parts_db[PARTS[i]], lasts_s));
      const swells = 1 - Math.exp(-lasts_s / (level > sound.swell ? SWELLS_S : CALMS_S));
      const swell = sound.swell + (level - sound.swell) * swells;
      sound = { level, bass, middle, treble, swell, flow: sound.flow + lasts_s * level };
      past.push({ time, sound });
      if (past[0].time < time - 2 * REMEMBERS_S) past = past.filter(one => one.time >= time - REMEMBERS_S);
      const before = beats.counted;
      beats.hear(bands_db, { time, lasts_s, isLoud: level > HEARD, quiet_db: quiet_db.level - shift_db });
      if (isMusic()) musicAt = time;
      if (swell > MUSIC.swell || beats.counted > before) stirredAt = time;
    },
    /** From -1 (only loud music counts) to 1 (whispers count, too). */
    setSensitivity(value) {
      shift_db = SENSITIVITY_DB * value;
    },
    /** The seconds of sound so far. */
    get time() {
      return time;
    },
    /** For how many seconds there has been no music. */
    get quiet_s() {
      return time - musicAt;
    },
    /** For how many seconds nothing has stood out of the quiet, music or not. This tells at once that a song is over;
     * `quiet_s` waits some seconds more, for beats that are far apart. */
    get still_s() {
      return time - stirredAt;
    },
    /** How many beats there were. */
    get counted() {
      return beats.counted;
    },
    /** Whether the beats of the last seconds make a rhythm, as in music, or are only strokes, as in speech. It takes a
     * moment to find out: not for every picture. */
    isRhythmic: () => isRhythm(beats.since(time - RHYTHM_S, time)),
    /** What an effect gets of this moment, or of one so many seconds after the last piece. */
    now(after_s = 0) {
      const moment = time + after_s;
      const before = { ...SILENCE, flow: past[0]?.sound.flow ?? 0 };
      return {
        ...sound,
        flow: sound.flow + after_s * sound.level,
        beats: beats.since(moment - BEATS_KEPT_S, moment),
        ago(seconds) {
          const isKept = seconds <= REMEMBERS_S;
          return (isKept && entryAt(past, moment - seconds + 1e-6)?.sound) || before;
        },
      };
    },
  };
}
