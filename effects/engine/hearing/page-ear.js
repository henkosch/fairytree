/* Listens to music: samples go in, and out comes what the lights need to know of
 * this moment (sound-features.js).
 *
 * It knows no microphone and no clock: time is the number of samples. So a test
 * hears a made-up song just as the page hears a real one.
 */
import { openSoundFeatures } from './sound-features.js';
import { openSpectrum } from './spectrum.js';

/** The parts of the sound, in Hz. A phone hears little of the lowest notes. */
const PARTS = {
  level: { from: 60, to: 12000 },
  bass: { from: 35, to: 180 },
  middle: { from: 180, to: 2500 },
  treble: { from: 4000, to: 12000 },
};
/** The bands in which the beats are looked for, each as much higher than the one before. */
const BANDS = { count: 18, from: 40, to: 11000, deep: 200 };

/** What is so weak, 90 dB below as loud as can be, no microphone hears. */
const LEAST_POWER = 1e-9;
/** So strong a silent room is about for the microphone of a phone or a computer, and so far above its quiet a sound has to
 * be to be as loud as can be (scale.js). */
const ROOM_DB = -75;
const FAR_DB = 31;

const PIECE_S = 0.0107; // so long a piece of sound is about, at every sample rate

/** `rate` is how many samples make a second. */
export function openPageEar({ rate }) {
  const size = 2 ** Math.round(Math.log2(rate * PIECE_S)); // of a piece
  const lasts_s = size / rate;
  const spectrumOf = openSpectrum(2 * size);
  const latest = new Float32Array(2 * size); // the last two pieces
  const pitchOf = hz => Math.min(size, Math.round((hz * 2 * size) / rate));
  const parts = Object.entries(PARTS).map(([name, { from, to }]) => {
    const first = pitchOf(from);
    // At a low rate there may be no such high notes at all: then the part is empty.
    return { name, from: Math.max(1, first), to: Math.min(size, Math.max(pitchOf(to), first + 1)) };
  });
  const bands = bandsOf(pitchOf);
  const room = {
    parts_db: Object.fromEntries(parts.map(({ name }) => [name, ROOM_DB])),
    bands_db: bands.map(() => ROOM_DB),
  };
  const moments = openSoundFeatures({ bands, apart: 2, room, far_db: FAR_DB });
  let strongest = null; // each band at its strongest since somebody asked, in dB
  let filled = 0; // samples of the piece that is being filled

  function hearPiece() {
    const strengths = spectrumOf(latest);
    const decibels = ({ from, to }) => {
      let power = 0;
      for (let i = from; i < to; i++) power += strengths[i] ** 2;
      return power === 0 ? -Infinity : 10 * Math.log10(power + LEAST_POWER);
    };
    const bands_db = bands.map(decibels);
    strongest = strongest ? strongest.map((db, i) => Math.max(db, bands_db[i])) : bands_db;
    moments.hear({
      parts_db: Object.fromEntries(parts.map(part => [part.name, decibels(part)])),
      bands_db,
      lasts_s,
    });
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
    setSensitivity: moments.setSensitivity,
    /** How strong each band was at its strongest since this was asked last, in dB; null if nothing was heard at all.
     * For the meter (meter-scale.js): it is what the microphone gives, in no measure of the room. */
    takeStrongest() {
      const taken = strongest;
      strongest = null;
      return taken;
    },
    now: () => moments.now(),
    /** The latest piece (sound.js), `at` being the seconds of sound so far. */
    get piece() {
      return moments.piece;
    },
    get time() {
      return moments.time;
    },
    get quiet_s() {
      return moments.quiet_s;
    },
    /** Whether anything stands out of the quiet of the room just now. */
    get isHeard() {
      return moments.isHeard;
    },
    /** How loud it has been lately, 0 to 1, without what is made up in silence. */
    get loudness() {
      return moments.loudness;
    },
    get counted() {
      return moments.counted;
    },
  };
}

/** The numbers of the pitches of each band in the spectrum, `from` the first and `to` the one after the last, and what
 * the beats want to know of it (beats.js). */
function bandsOf(pitchOf) {
  const { count, from: lowest, to: highest, deep } = BANDS;
  const edges = Array.from({ length: count + 1 }, (_, i) => lowest * (highest / lowest) ** (i / count));
  const bands = [];
  let from = 1;
  for (const edge of edges.slice(1)) {
    const to = pitchOf(edge);
    if (to <= from) continue; // narrower than what the spectrum tells apart
    bands.push({ from, to, isDeep: edge <= deep });
    from = to;
  }
  return bands;
}
