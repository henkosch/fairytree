/* Listens to music: samples go in, and out comes what the lights need to know of
 * this moment. How loud it is, in the measure of this room; the same for the deep,
 * the middle and the high notes; and the beats.
 *
 * It knows no microphone and no clock: time is the number of samples. So a test
 * hears a made-up song just as the page hears a real one.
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
import { openSpectrum } from './spectrum.js';

/** The three parts, in Hz, and from which strength on they count, in dB below as loud as can be. A phone hears
 * little of the lowest notes, and high notes are always weaker than deep ones. */
const PARTS = [
  { name: 'bass', from: 35, to: 180, quiet_db: -56 },
  { name: 'middle', from: 180, to: 2500, quiet_db: -58 },
  { name: 'treble', from: 4000, to: 12000, quiet_db: -68 },
];
const LEVEL = { from: 60, to: 12000, quiet_db: -54 };
/** Halfway to its ends the slider for the sensitivity moves that by so much. */
export const SENSITIVITY_DB = 20;

const PIECE_S = 0.0107; // so long a piece of sound is about, at every sample rate
const SOFTER_S = 0.13; // so slowly a level sinks: what the lights show has to glide
const SWELLS_S = 0.25;
const CALMS_S = 1.4;
const REMEMBERS_S = 5;
const BEATS_KEPT_S = 8;
const HEARD = 0.05; // what is softer strikes nothing

/** There is music as long as the song is so loud, or there are so many beats in so many seconds. */
const MUSIC = { swell: 0.35, beats: 5, seconds: 10 };

const SILENCE = { level: 0, bass: 0, middle: 0, treble: 0, swell: 0, flow: 0 };

const decibels = power => 10 * Math.log10(power + 1e-12);

/** How loud something is from 0 to 1, in the measure of the last seconds: a scale that follows the loudest and
 * the quietest. A sound that never changes, such as a fan or a cooker hood, is taken for the quiet of this room after a
 * while: it only counts what stands out of its own restlessness. */
function openScale(quiet_db) {
  const NARROWEST_DB = 6; // less than that between quiet and loud is no music
  const SINKS_DB = 2.5; // a second, after something louder
  const RISES_S = 8; // so slowly the quiet comes up to what never gets quieter
  const EDGE = 2.2; // times its restlessness, noise is hardly ever louder than on average
  const LEARNS_S = 1.5; // at the beginning much faster: nothing is known of the room yet
  let low = -200;
  let high = -200;
  let heard = -200;
  let since_s = 0;
  const restlessnessOf = openRestlessness();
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

/** `rate` is how many samples make a second. */
export function openHearing({ rate }) {
  const size = 2 ** Math.round(Math.log2(rate * PIECE_S)); // of a piece
  const lasts_s = size / rate;
  const spectrumOf = openSpectrum(2 * size);
  const latest = new Float32Array(2 * size); // the last two pieces
  const powerBetween = ({ from, to }, strengths) => {
    const pitchOf = hz => Math.min(size, Math.round((hz * 2 * size) / rate));
    let power = 0;
    for (let i = Math.max(1, pitchOf(from)); i < Math.max(pitchOf(to), pitchOf(from) + 1); i++) power += strengths[i] ** 2;
    return power;
  };
  const scales = [LEVEL, ...PARTS].map(part => ({ part, scale: openScale(part.quiet_db), shown: 0 }));
  const beats = openBeats({ rate, size, lasts_s });
  const longest = Math.ceil(REMEMBERS_S / lasts_s);
  const past = []; // `sound` after each piece, the latest last

  let filled = 0; // samples of the piece that is being filled
  let time = 0; // seconds heard so far
  let shift_db = 0;
  let sound = SILENCE;
  let musicAt = 0; // the second at which there was music for the last time

  const isMusic = () =>
    sound.swell > MUSIC.swell || beats.since(time - MUSIC.seconds, time).length >= MUSIC.beats;

  function hearPiece() {
    time += lasts_s;
    const strengths = spectrumOf(latest);
    const [level, bass, middle, treble] = scales.map(one => {
      const now = one.scale(decibels(powerBetween(one.part, strengths)), lasts_s, shift_db);
      one.shown = Math.max(now, one.shown * Math.exp(-lasts_s / SOFTER_S));
      return one.shown;
    });
    const swells = 1 - Math.exp(-lasts_s / (level > sound.swell ? SWELLS_S : CALMS_S));
    const swell = sound.swell + (level - sound.swell) * swells;
    sound = { level, bass, middle, treble, swell, flow: sound.flow + lasts_s * level };
    past.push(sound);
    if (past.length > longest) past.shift();
    beats.hear(strengths, { time, isLoud: level > HEARD, quiet_db: LEVEL.quiet_db - shift_db });
    if (isMusic()) musicAt = time;
  }

  return {
    /** Any number of samples, -1 to 1. */
    hear(samples) {
      let at = 0;
      while (at < samples.length) {
        const count = Math.min(size - filled, samples.length - at);
        // A driver that stumbles may come with something that is no number, and that would never be forgotten again.
        for (let i = 0; i < count; i++) {
          const sample = samples[at + i];
          latest[size + filled + i] = Number.isFinite(sample) ? sample : 0;
        }
        filled += count;
        at += count;
        if (filled < size) return;
        hearPiece();
        latest.copyWithin(0, size);
        filled = 0;
      }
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
    /** How many beats there were. */
    get counted() {
      return beats.counted;
    },
    /** What an effect gets of this moment. */
    now() {
      const last = past.length - 1;
      return {
        ...sound,
        beats: beats.since(time - BEATS_KEPT_S, time),
        ago: seconds => past[last - Math.round(seconds / lasts_s)] ?? { ...SILENCE, flow: past[0]?.flow ?? 0 },
      };
    },
  };
}
