/* How strong the sound is in each of eight bands of pitches, on a fixed scale: for the meter
 * that shows what a microphone really hears (frontend/panels/music/meter.js). The ear
 * (sound-features.js) measures everything by what is usual in the room, and makes something up in
 * silence. Nothing of that is in here.
 *
 * A strength is 0 at the bottom of the scale and 1 at its top, evenly in dB.
 */
import { OURS, WLED } from './device-ear.js';

const BARS = 8;
/** In dB below as loud as can be. A quiet room is near the bottom. */
const LOWEST = -85;
const HIGHEST = -10;

const decibelsOf = ({ amplitudeOf }, byte, band) => 20 * Math.log10(amplitudeOf(byte, band));
const shareOf = (db, from, to) => Math.min(1, Math.max(0, (db - from) / (to - from)));
/** Eight of any number of bands: of those that belong to one the strongest. */
const strongestOfEach = strengths =>
  Array.from({ length: BARS }, (_, i) => {
    const [from, to] = [i, i + 1].map(edge => (edge * strengths.length) / BARS);
    return Math.max(...strengths.slice(Math.floor(from), Math.ceil(to)));
  });

/** Of what this page hears by itself: how strong each of its bands is (page-ear.js). */
export const strengthsOfPage = bands_db => strongestOfEach(bands_db.map(db => shareOf(db, LOWEST, HIGHEST)));

/** Of a microphone device, from its 16 bytes (device-ear.js). WLED knows only a part of the scale, for each band
 * another one, so that part is taken for the whole. */
export const strengthsOfDevice = ({ isOurs, bytes }) =>
  strongestOfEach(Array.from(bytes, (byte, band) => (isOurs
    ? shareOf(decibelsOf(OURS, byte, band), LOWEST, HIGHEST)
    : shareOf(decibelsOf(WLED, byte, band), decibelsOf(WLED, 0, band), decibelsOf(WLED, 254, band)))));
