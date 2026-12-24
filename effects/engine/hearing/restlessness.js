/* What tells noise from music. */
import { openLately } from './lately.js';

/** How restless a sound is by itself, in dB: how much it usually differs from one moment to the next. Music glides from
 * stroke to stroke; noise is another one every hundredth of a second, the more so the deeper it is. It is the median,
 * so the strokes of a drum do not count. Pieces of sound may share some of their samples; those that are `apart` do not. */
export function openRestlessness(apart) {
  const LEARNS_DB = 6; // a second
  const last = Array(apart).fill(0);
  let usual = 0;
  return (db, lasts_s) => {
    const differs = Math.abs(db - last[0]);
    last.shift();
    last.push(db);
    usual = Math.max(0, usual + Math.sign(differs - usual) * LEARNS_DB * lasts_s);
    return usual;
  };
}

const LOOKS_S = 4;
const LASTS_S = 0.1; // so long a level has to last, or the least pieces of noise would count
/** On average of all pitches music goes up and down by more than its restlessness explains, in dB: what was measured by 1.3
 * at the very least and mostly by 3 to 20. Fans, rain and cooker hoods never do it by more than 0.5. */
const MOVES_DB = 0.9;
/** Says of a sound whether it goes on steadily, as a machine or an empty room does. Returns isSteady(bands_db, lasts_s) for
 * so many bands of pitches; until it has heard enough nothing is steady. */
export function openSteadiness({ count, apart }) {
  const bands = Array.from({ length: count }, () => ({
    level: null, lately: openLately(LOOKS_S), restlessnessOf: openRestlessness(apart),
  }));
  let heard_s = 0;
  /** By how much a band goes up and down, but for its restlessness. */
  function movesOf(band, db, lasts_s) {
    band.level = band.level === null ? db : band.level + (db - band.level) * (1 - Math.exp(-lasts_s / LASTS_S));
    band.lately.add(band.level, lasts_s);
    return band.lately.at(0.9) - band.lately.at(0.1) - band.restlessnessOf(db, lasts_s);
  }
  return (bands_db, lasts_s) => {
    const moves = bands.map((band, i) => movesOf(band, bands_db[i], lasts_s));
    heard_s += lasts_s;
    return heard_s > LOOKS_S && moves.reduce((sum, one) => sum + one, 0) / count < MOVES_DB;
  };
}
