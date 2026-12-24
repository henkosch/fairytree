/* The ear for a device that has listened itself and sends finished values: how strong
 * 16 bands of pitches are, a byte each. Two kinds of them are understood: WLED ("UDP
 * Sound Sync"), and our own addition to the Voice PE (packaging/voice-pe/esphome/tree_music), which
 * is finer where it is quiet.
 *
 * Whatever gain they have is all the same here: everything is measured by what is
 * usual in this room (sound-features.js).
 */
import { openSoundFeatures } from './sound-features.js';

export const BAND_COUNT = 16;
/** The bands of WLED: 0 is 43 to 86 Hz, 3 ends at 301, 11 begins at 2412, 15 ends at 9259. */
const PARTS = { level: [0, 16], bass: [0, 3], middle: [3, 11], treble: [11, 16] };
const DEEP = 3; // so many bands are those of a kick drum

/** Ours: 254 times the square root of the amplitude, 1 being as loud as can be. The least of its steps are large, from 1 to
 * 2 it is 12 dB, and a quiet room would leap. So the ear takes everything for as strong as a 3 at `least`. `least_db`
 * is what makes a beat (beats.js): its pieces are longer than those of a page, so noise is steadier in them. */
export const OURS = { amplitudeOf: byte => (byte / 254) ** 2, least: (3 / 254) ** 2, least_db: 1, far_db: 31 };
/** WLED, with its usual "square root" scale (postProcessFFTResults in audio_reactive.cpp), backwards. It takes 6 off
 * before the root, so everything below that is 0, and nobody knows how quiet it is. */
export const WLED = {
  amplitudeOf(byte, band) {
    const root = ((byte / 255) * 16) / (0.85 + band / 4.5);
    return (Math.max(1, root ** 2) + 6) / 0.38 / 1023;
  },
  least: 0,
  least_db: 1, // it has smoothed them already, and knows only a third of the range
  far_db: 10,
};

/** Such a device says something every 20 to 25 ms. After so long without a word nothing is heard any more. */
const SILENT_S = 0.25;
/** Of a longer silence only the last seconds are gone through in small steps. */
const LATELY_S = 8;

const decibels = powers => 10 * Math.log10(powers.reduce((sum, power) => sum + power, 0));

/** `isOurs`: it says that it is one of ours; otherwise it speaks as WLED does. */
export function openDeviceEar({ isOurs }) {
  const kind = isOurs ? OURS : WLED;
  const bands = Array.from({ length: BAND_COUNT }, (_, i) => ({ isDeep: i < DEEP }));
  /** How strong the sound is that these bytes stand for, all of it and each of the bands. */
  function strengthsOf(bytes) {
    const powers = Array.from(bytes, (byte, band) => kind.amplitudeOf(byte, band) ** 2 + kind.least ** 2);
    const parts = Object.entries(PARTS).map(([name, [from, to]]) => [name, decibels(powers.slice(from, to))]);
    return { parts_db: Object.fromEntries(parts), bands_db: powers.map(power => decibels([power])) };
  }
  const { least_db, far_db } = kind;
  const room = strengthsOf(new Uint8Array(BAND_COUNT)); // a silent one is hardly more than nothing
  const moments = openSoundFeatures({ bands, apart: 1, least_db, far_db, room });
  let heardAt = null; // on the clock of whoever calls

  /** Packets get lost: then the last sound lasted longer, or it was silent. Of the room that says nothing. */
  function silentUntil(now) {
    if (heardAt === null) return;
    const before_s = now - heardAt - LATELY_S;
    if (before_s > 0) hearNothing(before_s);
    while (now - heardAt > SILENT_S) hearNothing(SILENT_S / 2);
  }
  function hearNothing(lasts_s) {
    moments.hearNothing(lasts_s);
    heardAt += lasts_s;
  }
  return {
    /** The bands as they are at the second `now`. Returns whether that is a beat. */
    hear(bytes, now) {
      silentUntil(now);
      const before = moments.counted;
      // Some come at once, after a moment in which the Wi-Fi held its breath.
      if (heardAt !== null) moments.hear({ ...strengthsOf(bytes), lasts_s: Math.max(0.002, now - heardAt) });
      heardAt = Math.max(heardAt ?? now, now);
      return moments.counted > before;
    },
    setSensitivity: moments.setSensitivity,
    /** The latest piece (sound.js), its times counted from the first one it heard. */
    get piece() {
      return moments.piece;
    },
    /** What an effect gets of the second `now`. */
    now(now) {
      silentUntil(now);
      return moments.now(heardAt === null ? 0 : Math.max(0, now - heardAt));
    },
    /** For how many seconds nothing has stood out of the quiet: Infinity if nothing ever did. */
    get still_s() {
      return moments.still_s;
    },
    /** Whether anything stands out of the quiet just now. */
    get isHeard() {
      return moments.isHeard;
    },
    /** How loud it has been lately, 0 to 1. */
    get loudness() {
      return moments.loudness;
    },
  };
}
