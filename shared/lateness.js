/* How late something comes that was made on another clock, over a way that is once quick and
 * once slow. At home that is a few milliseconds; by way of the internet, as with Home
 * Assistant Link, once 60 and once 180. Shown as it comes, every movement would stumble and
 * the beat would limp. So all of it is to be shown equally late: as late as nearly all of it
 * comes.
 */
const LOOKS_BACK_S = 6;                  // so long back it is seen how late they are
const NEARLY_ALL = 0.85;                 // the share of them that has to come in time
export const LONGEST_S = 0.15;           // nothing waits longer for the others: the music does not wait either
const EVEN_S = 0.025;                    // so little unevenness nobody sees, and at home nothing waits
const FOLLOWS = 0.1;                     // so much it changes each time, or it would stumble itself

/** Returns late(made_s, now): something has come that was made at `made_s` on its clock, and now it is `now` on ours. The
 * answer is how much later than on its clock everything has to be shown on ours. */
export function openLateness() {
  let recent = [];                       // { at, late } of the last ones
  let late_s = null;

  /** By those that came lately. The other clock may show any time, so only the differences between them say something. */
  function wanted() {
    const sorted = recent.map(({ late }) => late).sort((a, b) => a - b), [fastest] = sorted;
    const nearlyAll = sorted[Math.floor(NEARLY_ALL * (sorted.length - 1))];
    return nearlyAll - fastest < EVEN_S ? fastest : Math.min(nearlyAll, fastest + LONGEST_S);
  }
  return (made_s, now) => {
    recent = recent.filter(({ at }) => now - at < LOOKS_BACK_S);
    recent.push({ at: now, late: now - made_s });
    late_s = late_s === null ? wanted() : late_s + (wanted() - late_s) * FOLLOWS;
    return late_s;
  };
}
