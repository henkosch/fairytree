/* Finds the beats in music, or rather whatever begins with a stroke: a drum, a
 * plucked string, a hand that claps.
 *
 * At a stroke many pitches get louder at once. So the rise of every band of
 * pitches since a moment ago is added up ("spectral flux"), and where that sticks
 * out of what was usual in the last seconds, something was struck. It is said at
 * once: waiting for the top of the rise would make the lights late.
 */
import { openRestlessness } from './restlessness.js';

const BANDS = 18;
const LOWEST = 40; // Hz
const HIGHEST = 11000;
const DEEP = 200; // up to here it is a kick drum or a bass
const DEEP_COUNTS = 2.5; // it carries the beat, so it counts more

const LOOKS_BACK = 3; // pieces of sound: neighbours share half of their samples, and noise is never the same
const APART_S = 0.2; // no two beats are closer together
const LEAST_APART_S = 0.08; // but for one that is much stronger or deeper: a drum just after a rattle
const DEEPER = 0.1;
const GROWS_S = 0.035; // so long a stroke may turn out stronger than it began
const LEAST_DB = 1.5; // the average rise of all bands
const NOISE = 1; // times its restlessness a band may get louder for no reason
const USUAL_S = 1.5; // what is usual is learnt in this time
const PEAK_S = 5; // and what is strong is forgotten in this
const BAND_QUIET_DB = 14; // a single band is weaker than all of the sound

/** `size` pieces of sound follow each other every `lasts_s`; the spectrum has `size` pitches. */
export function openBeats({ rate, size, lasts_s }) {
  const bands = bandsOf(rate, size).map(band => ({ ...band, restlessnessOf: openRestlessness() }));
  const total = bands.reduce((sum, { counts }) => sum + counts, 0);
  let before = []; // each band in the last pieces, the latest first
  let usual = 0;
  let strongest = 0;
  let counted = 0;
  const beats = []; // { number, time, strength, high }

  /** How much louder the bands have become, on average: all of them, and the deep ones only. */
  function riseOf(now) {
    let all = 0;
    let deep = 0;
    bands.forEach(({ counts, isDeep, restlessnessOf }, i) => {
      const byItself = NOISE * restlessnessOf(now[i], lasts_s);
      const rise = counts * Math.max(0, now[i] - Math.max(...before.map(piece => piece[i])) - byItself);
      all += rise;
      if (isDeep) deep += rise;
    });
    return { rise: all / total, high: all ? 1 - deep / all : 1 };
  }
  function note({ rise, high }, time, isLoud) {
    const latest = beats.at(-1);
    const since = latest ? time - latest.time : Infinity;
    const strength = Math.min(1, rise / Math.max(strongest, 2 * LEAST_DB));
    if (since <= GROWS_S && strength > latest.strength) Object.assign(latest, { strength, high });
    const sticksOut = rise > LEAST_DB && rise > 0.6 + 2 * usual && rise > 0.35 * strongest;
    const isNext = !latest || strength > 1.4 * latest.strength || high < latest.high - DEEPER;
    const isApart = since >= (isNext ? LEAST_APART_S : APART_S);
    if (!isLoud || !sticksOut || !isApart) return;
    counted++;
    beats.push({ number: counted, time, strength: Math.max(0.3, strength), high });
    if (beats.length > 64) beats.shift();
  }
  return {
    get counted() {
      return counted;
    },
    /** A spectrum. `isLoud`: there is something to hear; what is weaker than `quiet_db` is nothing. */
    hear(strengths, { time, isLoud, quiet_db }) {
      const now = bands.map(({ from, to }) => {
        let power = 0;
        for (let i = from; i < to; i++) power += strengths[i] ** 2;
        return Math.max(quiet_db - BAND_QUIET_DB, 10 * Math.log10(power + 1e-12));
      });
      if (before.length === LOOKS_BACK) {
        const heard = riseOf(now);
        strongest = Math.max(heard.rise, strongest * Math.exp(-lasts_s / PEAK_S));
        note(heard, time, isLoud);
        usual += (heard.rise - usual) * (1 - Math.exp(-lasts_s / USUAL_S));
      }
      before = [now, ...before].slice(0, LOOKS_BACK);
    },
    /** Those after `from`, as they look at the moment `time`, the oldest first. */
    since: (from, time) =>
      beats
        .filter(beat => beat.time > from)
        .map(({ number, time: began, strength, high }) => ({ number, age: time - began, strength, high })),
  };
}

/** Bands of pitches, each as much higher than the one before: the numbers of its pitches in the spectrum, `from` the first
 * and `to` the one after the last. */
function bandsOf(rate, size) {
  const pitchOf = hz => (hz * 2 * size) / rate;
  const edges = Array.from({ length: BANDS + 1 }, (_, i) => LOWEST * (HIGHEST / LOWEST) ** (i / BANDS));
  const bands = [];
  let from = 1;
  for (const edge of edges.slice(1)) {
    const to = Math.min(size, Math.round(pitchOf(edge)));
    if (to <= from) continue; // narrower than what the spectrum tells apart
    const isDeep = edge <= DEEP;
    bands.push({ from, to, isDeep, counts: isDeep ? DEEP_COUNTS : 1 });
    from = to;
  }
  return bands;
}
