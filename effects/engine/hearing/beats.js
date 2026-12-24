/* Finds the beats in music, or rather whatever begins with a stroke: a drum, a
 * plucked string, a hand that claps.
 *
 * At a stroke many pitches get louder at once. So the rise of every band of
 * pitches since a moment ago is added up ("spectral flux"), and where that sticks
 * out of what was usual in the last seconds, something was struck. It is said at
 * once: waiting for the top of the rise would make the lights late.
 */
import { openRestlessness } from './restlessness.js';

const DEEP_COUNTS = 2.5; // a kick drum or a bass carries the beat, so it counts more

const APART_S = 0.2; // no two beats are closer together
const LEAST_APART_S = 0.055; // but for one that is much stronger or deeper: a drum just after a rattle
const DEEPER = 0.1;
const GROWS_S = 0.035; // so long a stroke may turn out stronger than it began
const USUAL_LEAST_DB = 1.5; // the average rise of all bands
const NOISE = 1; // times its restlessness a band may get louder for no reason
const MOST_DB = 8; // more a band never rises: the first stroke after a silence would make all others look weak
const BEGINS_S = 1; // so long nothing is a beat: it has to learn first how restless the sound is
const USUAL_S = 1.5; // what is usual is learnt in this time
const PEAK_S = 3; // and what is strong is forgotten in this

/** `bands` are bands of pitches from the lowest to the highest; `isDeep`: it is one of a kick drum or a bass. Pieces of
 * sound that are `apart` have nothing in common any more. `least_db`: so much all bands have to get louder on average. */
export function openBeats({ bands: given, apart, least_db = USUAL_LEAST_DB }) {
  const looksBack = apart + 1; // pieces of sound, for noise is never the same
  const bands = given.map(({ isDeep }) => ({
    isDeep,
    counts: isDeep ? DEEP_COUNTS : 1,
    restlessnessOf: openRestlessness(apart),
  }));
  const total = bands.reduce((sum, { counts }) => sum + counts, 0);
  let before = []; // each band in the last pieces, the latest first
  let usual = 0;
  let strongest = 0;
  let counted = 0;
  let numbers = 0;
  let heard_s = 0;
  let latest = null; // of those that were heard
  const beats = []; // { number, time, strength, high, isMadeUp }
  function add(beat) {
    beats.push({ number: ++numbers, ...beat });
    if (beats.length > 64) beats.shift();
    return beats.at(-1);
  }

  /** How much louder the bands have become, on average: all of them, and the deep ones only. */
  function riseOf(now, lasts_s) {
    let all = 0;
    let deep = 0;
    bands.forEach(({ counts, isDeep, restlessnessOf }, i) => {
      const byItself = NOISE * restlessnessOf(now[i], lasts_s);
      const louder = now[i] - Math.max(...before.map(piece => piece[i])) - byItself;
      const rise = counts * Math.min(MOST_DB, Math.max(0, louder));
      all += rise;
      if (isDeep) deep += rise;
    });
    return { rise: all / total, high: all ? 1 - deep / all : 1 };
  }
  function note({ rise, high }, { time, lasts_s }) {
    const since = latest ? time - latest.time : Infinity;
    const strength = Math.min(1, rise / Math.max(strongest, 2 * least_db));
    if (since <= Math.max(GROWS_S, 1.5 * lasts_s) && strength > latest.strength) Object.assign(latest, { strength, high });
    const sticksOut = rise > least_db && rise > 0.4 * least_db + 1.5 * usual && rise > 0.35 * strongest;
    const isNext = !latest || strength > 1.4 * latest.strength || high < latest.high - DEEPER;
    const isApart = since >= (isNext ? LEAST_APART_S : APART_S);
    if (!sticksOut || !isApart || heard_s < BEGINS_S) return;
    counted++;
    latest = add({ time, strength: Math.max(0.3, strength), high });
  }
  return {
    get counted() {
      return counted;
    },
    /** How strong each band is now, in dB, and from which strength on it counts (scale.js): what is below that rises and
     * sinks for no reason. */
    hear(bands_db, { time, lasts_s, countFrom_db }) {
      if (countFrom_db.includes(-Infinity)) return; // the microphone has not begun yet
      const now = bands_db.map((db, i) => Math.max(countFrom_db[i], db));
      heard_s += lasts_s;
      if (before.length === looksBack) {
        const heard = riseOf(now, lasts_s);
        strongest = Math.max(heard.rise, strongest * Math.exp(-lasts_s / PEAK_S));
        note(heard, { time, lasts_s });
        usual += (heard.rise - usual) * (1 - Math.exp(-lasts_s / USUAL_S));
      }
      before = [now, ...before].slice(0, looksBack);
    },
    /** How many were heard after `from`. */
    heardSince: from => beats.filter(beat => beat.time > from && !beat.isMadeUp).length,
    /** One that nobody has heard, for the time in which it is quiet (idle-sound.js). */
    makeUp: beat => add({ ...beat, isMadeUp: true }),
    /** The last one, { number, at, strength, high }, or null. */
    latest() {
      if (!beats.length) return null;
      const { number, time: at, strength, high } = beats.at(-1);
      return { number, at, strength, high };
    },
  };
}
