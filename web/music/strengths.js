/* How strong the sound is in each of eight bands of pitches, on a fixed scale: for the meter
 * that shows what a microphone really hears (web/app/panels/music/meter.js). The ear
 * (moments.js) measures everything by what is usual in the room, and makes something up in
 * silence. Nothing of that is in here.
 *
 * A strength is 0 at the bottom of the scale and 1 at its top, evenly in dB.
 */
import { BANDS, SENSITIVITY_DB, USUAL_QUIET_DB, quietOf, strongestOfEach } from './moments.js';
import { BAND_COUNT, OURS, WLED, decibelsOf } from './values.js';

/** In dB below as loud as can be. A quiet room is near the bottom. */
const LOWEST = -85;
const HIGHEST = -10;

const within = value => Math.min(1, Math.max(0, value));
/** `scaleOf(band)` is { from, to } in dB for one of `count` bands, and `quiet_db` as in moments.js. */
function openMeasure({ count, scaleOf, quiet_db }) {
  const shareOf = (db, band) => {
    const { from, to } = scaleOf(band);
    return within((db - from) / (to - from));
  };
  return {
    /** Eight strengths, from how strong each of the bands is. */
    strengths: bands_db => strongestOfEach(bands_db.map(shareOf)),
    /** For each of the eight the strength from which on the ear counts it, with this sensitivity. */
    countsFrom: sensitivity =>
      Array.from({ length: BANDS }, (_, i) => {
        const band = Math.round((i / (BANDS - 1)) * (count - 1));
        return shareOf(quietOf(i, quiet_db) - SENSITIVITY_DB * sensitivity, band);
      }),
  };
}

const usual = () => ({ from: LOWEST, to: HIGHEST });
/** Of what this page hears by itself (hearing.js), which has so many bands. */
export const measureOfPage = count => openMeasure({ count, scaleOf: usual, quiet_db: USUAL_QUIET_DB });

/** Of a microphone device: `strengths(bytes)` takes its 16 bytes (values.js). WLED knows only a part of the scale, for
 * each band another one, so that part is taken for the whole. */
export function measureOfDevice({ isOurs }) {
  const kind = isOurs ? OURS : WLED;
  const partOfWled = band => ({ from: decibelsOf(kind, 0, band), to: decibelsOf(kind, 254, band) });
  const { strengths, countsFrom } = openMeasure({
    count: BAND_COUNT,
    scaleOf: isOurs ? usual : partOfWled,
    quiet_db: kind.quiet_db ?? USUAL_QUIET_DB,
  });
  return { countsFrom, strengths: bytes => strengths(Array.from(bytes, (byte, band) => decibelsOf(kind, byte, band))) };
}
