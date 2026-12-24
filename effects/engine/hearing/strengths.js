/* How strong the sound is in each of eight bands of pitches, on a fixed scale: for the meter
 * that shows what a microphone really hears (frontend/panels/music/meter.js). The ear
 * (moments.js) measures everything by what is usual in the room, and makes something up in
 * silence. Nothing of that is in here.
 *
 * A strength is 0 at the bottom of the scale and 1 at its top, evenly in dB. The sound of a
 * moment is { strengths, countsFrom, isHeard }: the strengths, for each from where on the ear
 * counts it, null where a mark for that would say little, and whether any of it does count.
 */
import { BANDS, SENSITIVITY_DB, USUAL_QUIET_DB, quietOf, strongestOfEach } from './moments.js';
import { BAND_COUNT, OURS, WLED, decibelsOf, partsOf } from './values.js';

/** In dB below as loud as can be. A quiet room is near the bottom. */
const LOWEST = -85;
const HIGHEST = -10;
const STANDS_OUT_DB = 2.5; // with less than that the lights hardly stir (openScale in moments.js)

const within = value => Math.min(1, Math.max(0, value));
/** `scaleOf(band)` is { from, to } in dB for one of `count` bands, and `quiet_db` as in moments.js. */
function openMeasure({ count, scaleOf, quiet_db }) {
  const shareOf = (db, band) => {
    const { from, to } = scaleOf(band);
    return within((db - from) / (to - from));
  };
  /** For each of the eight the strength from which on the ear counts it. */
  const marksAt = sensitivity =>
    Array.from({ length: BANDS }, (_, i) => {
      const band = Math.round((i / (BANDS - 1)) * (count - 1));
      return shareOf(quietOf(i, quiet_db) - SENSITIVITY_DB * sensitivity, band);
    });
  return {
    strengths: bands_db => strongestOfEach(bands_db.map(shareOf)),
    /** The sound of a moment, from how strong each of the bands is. */
    soundOf(bands_db, sensitivity) {
      const strengths = strongestOfEach(bands_db.map(shareOf));
      const countsFrom = marksAt(sensitivity);
      return { strengths, countsFrom, isHeard: strengths.some((strength, i) => strength > countsFrom[i]) };
    },
  };
}

const usual = () => ({ from: LOWEST, to: HIGHEST });
/** Of what this page hears by itself (hearing.js), which has so many bands. */
export const measureOfPage = count => openMeasure({ count, scaleOf: usual, quiet_db: USUAL_QUIET_DB });

const bandsOf = (kind, bytes) => Array.from(bytes, (byte, band) => decibelsOf(kind, byte, band));
/** Of a microphone device, from its 16 bytes (values.js). */
export const measureOfDevice = ({ isOurs }) => (isOurs ? measureOfOurs() : measureOfWled());
function measureOfOurs() {
  const { soundOf } = openMeasure({ count: BAND_COUNT, scaleOf: usual, quiet_db: USUAL_QUIET_DB });
  return { soundOf: (bytes, sensitivity) => soundOf(bandsOf(OURS, bytes), sensitivity) };
}
/** WLED knows only a part of the scale, for each band another one, so that part is taken for the whole. What the ear
 * takes of it are rather the bands together, so there are no marks. */
function measureOfWled() {
  const scaleOf = band => ({ from: decibelsOf(WLED, 0, band), to: decibelsOf(WLED, 254, band) });
  const { strengths } = openMeasure({ count: BAND_COUNT, scaleOf, quiet_db: WLED.quiet_db });
  const nothing_db = partsOf(WLED, new Uint8Array(BAND_COUNT));
  return {
    soundOf(bytes, sensitivity) {
      // Its silence is not far below what counts. So a sensitive ear goes by what stands out of that.
      const quietAt = part => Math.max(WLED.quiet_db[part] - SENSITIVITY_DB * sensitivity, nothing_db[part]);
      const isHeard = Object.entries(partsOf(WLED, bytes)).some(([part, db]) => db > quietAt(part) + STANDS_OUT_DB);
      return { strengths: strengths(bandsOf(WLED, bytes)), countsFrom: null, isHeard };
    },
  };
}
