/* How loud something is from 0 to 1. Nobody tells the ear how strong the sound of a microphone
 * is: one beside the loudspeaker gives a hundred times as much as one that takes music for
 * noise, and a party a hundred times as much as a song in the background. So it learns that from
 * what it hears, for each part of the sound and each band of pitches by itself. It learns two
 * things:
 *
 *   the quiet of this room     what is below counts for nothing. It sinks quickly to what is
 *                  quieter, and comes up to what never is: within some seconds to what goes on
 *                  steadily, a fan or a cooker hood; but to music, which goes up and down, so
 *                  slowly that a whole evening of it is not taken for silence.
 *   what this music does       from what was usually soft in the last seconds to what was usually
 *                  loud: that is the scale. So dense and loud music moves the lights through all of
 *                  their range, just as a soft one does. Usually, for one loudest stroke would press
 *                  all others down: what is beyond is as loud, or as soft, as can be. But the top
 *                  is always far above the quiet: in a silent room nobody's slippers are loud.
 *
 * What counts is only what stands out of the quiet, by more than that is restless itself:
 * noise is another one every hundredth of a second, and hardly ever steady.
 */
import { openLately } from './lately.js';
import { openRestlessness } from './restlessness.js';

const LASTS_S = 0.1; // the least pieces of noise are of all strengths; only what lasts a little says how quiet it is
const SINKS_S = 0.1;
const RISES_S = { steady: 8, moving: 900 };

/** So much above the quiet a sound begins to count, in dB, and that many times its restlessness are added. */
const STANDS_OUT = { db: 2, restlessness: 1.8 };
/** And by so much more what is to be a beat. */
const STRIKES_DB = 5;
/** Nothing nearer to the quiet than that is as loud as can be. */
const FAR_DB = 22;

/** The seconds that make the scale, and for which share of them it was softer than its soft end and than its loud one. */
const SONG = { seconds: 4, soft: 0.35, loud: 0.92 };
/** So many dB there are at least between its ends: a chord that is held is loud, though nothing is softer. */
const NARROWEST_DB = { played: 5, steady: 8 };

/** Where something is between two ends, 0 to 1. */
const within = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Pieces of sound that are `apart` have nothing in common any more (restlessness.js). */
export function openScale(apart) {
  const restlessnessOf = openRestlessness(apart);
  const song = openLately(SONG.seconds);
  const glide = openLately(SONG.seconds);
  let shortly = null; // how strong it was in the last moments
  let quiet = null;
  let countsFrom = -Infinity;
  let strikesFrom = -Infinity;
  let soft = -Infinity;
  let loud = -Infinity;
  let latest = -Infinity;

  function learn(db, lasts_s, { isPlayed, isSteady, caution }) {
    const glided = (from, to, seconds) => from + (to - from) * (1 - Math.exp(-lasts_s / seconds));
    shortly = glided(shortly ?? db, db, LASTS_S);
    glide.add(shortly, lasts_s);
    quiet = glided(quiet ?? db, shortly, shortly < quiet ? SINKS_S : RISES_S[isSteady ? 'steady' : 'moving']);
    countsFrom = quiet + caution * (STANDS_OUT.db + STANDS_OUT.restlessness * restlessnessOf(db, lasts_s));
    strikesFrom = countsFrom + caution * STRIKES_DB;
    song.add(db, lasts_s);
    loud = Math.max(song.at(SONG.loud), quiet + caution * FAR_DB);
    soft = Math.max(countsFrom, Math.min(song.at(SONG.soft), loud - caution * NARROWEST_DB[isPlayed ? 'played' : 'steady']));
  }
  return {
    /** Hears a piece of sound of so many dB that lasts so long. No sound at all, -Infinity, says nothing of the room: a
     * microphone that has not begun yet gives that, or a device whose packets are lost. `isPlayed`: there are beats.
     * `isSteady`: it goes on without going up and down.
     * `caution`: so many times as much as usual it has to stand out, 1 being usual. */
    hear(db, lasts_s, how) {
      latest = db;
      if (db !== -Infinity) learn(db, lasts_s, how);
    },
    /** How loud the latest piece was, 0 to 1, on the scale of this music. */
    get inSong() {
      return latest === -Infinity ? 0 : within(latest, soft, loud);
    },
    /** The same on a scale that begins with the quiet of the room: how far it stands out of that. */
    get inRoom() {
      return latest === -Infinity ? 0 : within(latest, countsFrom, loud);
    },
    /** From which strength on it counts now, in dB: -Infinity if nothing was heard yet. */
    get countsFrom() {
      return countsFrom;
    },
    /** And from which on it may be a beat. */
    get strikesFrom() {
      return strikesFrom;
    },
    /** By how much it went up and down in the last seconds, in dB. */
    get moves() {
      return (glide.at(0.9) ?? 0) - (glide.at(0.1) ?? 0);
    },
  };
}
