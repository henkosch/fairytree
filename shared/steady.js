/* Makes pictures that come unevenly even again, as those of another light program do on their
 * way to a page: the ones that were quick wait for a moment, and all are seen equally late
 * (lateness.js).
 *
 * Those that are later still are shown at once, or not at all if a newer one was there
 * before. So nothing piles up.
 */
import { LONGEST_S, openLateness } from './lateness.js';

const LITTLE_S = 0.004;                  // not worth a wait
const MOST_FPS = 60;                     // more are not shown, however many come: the newest counts
const EARLY_S = 0.005;                   // so much too early is on time

/** `show(picture)` is called when one is due; `clock` tells the seconds. */
export function openSteady({ show, clock }) {
  const lateness = openLateness();
  let shown = -1;                        // the number of the last one that was
  let nextAt = -Infinity;                // before that no other one is shown
  let next = null;                       // { number, picture }: due, but too soon after the last one
  const waiting = new Set();             // timers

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
      const wait_s = made_s === undefined ? 0 : Math.min(LONGEST_S, made_s + lateness(made_s, now) - now);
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
