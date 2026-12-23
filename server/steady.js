/* Makes pictures that come unevenly even again. A page that hears music sends each as
 * soon as it is made. At home they take a few milliseconds; by way of the internet, as
 * with Home Assistant Cloud, once 60 and once 180. Shown as they come, every movement
 * would stumble and the beat would limp. So those that were quick wait for a moment, and
 * all are seen equally late: as late as nearly all of them manage.
 *
 * Those that are later still are shown at once, or not at all if a newer one was there
 * before. So nothing piles up.
 */
const LOOKS_BACK_S = 6;                  // so long back it is seen how late they are
const NEARLY_ALL = 0.85;                 // the share of them that has to come in time
const LONGEST_S = 0.15;                  // no picture waits longer for the others: the music does not wait either
const EVEN_S = 0.025;                    // so little unevenness nobody sees, and at home nothing waits
const LITTLE_S = 0.004;                  // not worth a wait
const FOLLOWS = 0.1;                     // so much the wait changes with every picture, or it would stumble itself
const MOST_FPS = 60;                     // more are not shown, however many come: the newest counts
const EARLY_S = 0.005;                   // so much too early is on time

/** `show(picture)` is called when one is due; `clock` tells the seconds. */
export function openSteady({ show, clock }) {
  let recent = [];                       // { at, late } of the last ones: when they came, and how long after they were made
  let late_s = null;                     // so late all of them are shown
  let shown = -1;                        // the number of the last one that was
  let nextAt = -Infinity;                // before that no other one is shown
  let next = null;                       // { number, picture }: due, but too soon after the last one
  const waiting = new Set();             // timers

  /** How late they should be shown, by those that came lately. The clock of the page is another one, so only the
   * differences between them say something. */
  function wantedLateness() {
    const sorted = recent.map(({ late }) => late).sort((a, b) => a - b), [fastest] = sorted;
    const nearlyAll = sorted[Math.floor(NEARLY_ALL * (sorted.length - 1))];
    return nearlyAll - fastest < EVEN_S ? fastest : Math.min(nearlyAll, fastest + LONGEST_S);
  }
  function note(late, now) {
    recent = recent.filter(({ at }) => now - at < LOOKS_BACK_S);
    recent.push({ at: now, late });
    const wanted = wantedLateness();
    late_s = late_s === null ? wanted : late_s + (wanted - late_s) * FOLLOWS;
  }
  function after(seconds, act) {
    const timer = setTimeout(() => {
      waiting.delete(timer);
      act();
    }, 1000 * seconds);
    waiting.add(timer);
  }
  /** One is due: it is shown now, or in a moment if the last one has just been. */
  function pass(number, picture) {
    if (number <= shown || number <= next?.number) return;
    const tooSoon_s = nextAt - EARLY_S - clock(), isFirst = !next;
    next = { number, picture };
    if (tooSoon_s <= 0) showNext();
    else if (isFirst) after(tooSoon_s, showNext);
  }
  function showNext() {
    if (!next) return;
    const { number, picture } = next;
    next = null;
    shown = number;
    nextAt = Math.max(nextAt, clock()) + 1 / MOST_FPS;
    show(picture);
  }
  return {
    /** Picture `number` has come. `made_s` is when it was made on the page's clock; if that is not known it is due at
     * once. Returns whether it is of any use: one that was overtaken is not. */
    take(number, made_s, picture) {
      if (number <= shown) return false;
      const now = clock();
      if (made_s !== undefined) note(now - made_s, now);
      const wait_s = made_s === undefined ? 0 : Math.min(LONGEST_S, made_s + late_s - now);
      if (wait_s < LITTLE_S) pass(number, picture);
      else after(wait_s, () => pass(number, picture));
      return true;
    },
    /** What still waits is not shown any more. */
    close() {
      for (const timer of waiting) clearTimeout(timer);
      waiting.clear();
      next = null;
    },
  };
}
