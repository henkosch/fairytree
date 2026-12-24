/* How loud something is from 0 to 1, in the measure of this room. Nobody tells the ear how
 * strong the sound of a microphone is: one beside the loudspeaker gives a hundred times as
 * much as one that takes music for noise. So it learns both ends of the scale from what it
 * hears, for each part of the sound and each band of pitches by itself:
 *
 *   its quiet      sinks quickly to what is quieter, and comes up slowly to what never is. While
 *                  something plays that takes minutes, or a long chord would be taken for
 *                  silence. What goes on without a stroke, a fan or a cooker hood, is the quiet of
 *                  this room within some seconds.
 *   its loud       is what is usually loud here, and not the one loudest stroke, or everything else
 *                  would lie far below that: about a sixth of the music is louder, and that is as
 *                  loud as can be. It sinks in some seconds, so a soft song soon has the whole scale
 *                  after a loud one.
 *
 * What counts is only what stands out of the quiet, by more than that is restless itself:
 * noise is another one every hundredth of a second, and hardly ever steady.
 */
import { openRestlessness } from './restlessness.js';

const LASTS_S = 0.1; // the least pieces of noise are of all strengths; only what lasts a little says how quiet it is
const SINKS_S = 0.1;
const RISES_S = { played: 60, steady: 8 };
/** So many dB a second the loud end comes up while it is louder, and sinks while it is softer. The one is five times the
 * other, so it rests where a sixth of the time is louder. When music begins it has to be there soon. */
const LOUDER_DB = { played: 10, steady: 50 };
const SOFTER_DB = 2;

/** So much above its quiet a sound begins to count, in dB, and that many times its restlessness are added. */
const STANDS_OUT = { db: 1, restlessness: 1.8 };
/** With less than that between where it counts and its loud nothing is as loud as can be: in a quiet room there is nothing
 * louder, and it is quiet all the same. */
const NARROWEST_DB = 8;

/** Pieces of sound that are `apart` have nothing in common any more (restlessness.js). */
export function openScale(apart) {
  const restlessnessOf = openRestlessness(apart);
  let lately = null; // how strong it was in the last moments
  let quiet = null;
  let loud = null;
  let countsFrom = -Infinity;

  function learn(db, lasts_s, { isPlayed, caution }) {
    const glided = (from, to, seconds) => from + (to - from) * (1 - Math.exp(-lasts_s / seconds));
    const pace = isPlayed ? 'played' : 'steady';
    lately = glided(lately ?? db, db, LASTS_S);
    quiet = glided(quiet ?? db, lately, lately < quiet ? SINKS_S : RISES_S[pace]);
    countsFrom = quiet + caution * (STANDS_OUT.db + STANDS_OUT.restlessness * restlessnessOf(db, lasts_s));
    loud ??= db;
    loud = Math.max(loud + lasts_s * (db > loud ? LOUDER_DB[pace] : -SOFTER_DB), countsFrom + caution * NARROWEST_DB);
  }
  return {
    /** How loud a piece of sound of so many dB is that lasts so long. No sound at all, -Infinity, says nothing of the room:
     * a microphone that has not begun yet gives that, or a device whose packets are lost. `isPlayed`: there are beats.
     * `caution`: so many times as much as usual it has to stand out, 1 being usual. */
    hear(db, lasts_s, how) {
      if (db === -Infinity) return 0;
      learn(db, lasts_s, how);
      return Math.min(1, Math.max(0, (db - countsFrom) / (loud - countsFrom)));
    },
    /** From which strength on it counts now, in dB: -Infinity if nothing was heard yet. */
    get countsFrom() {
      return countsFrom;
    },
  };
}
