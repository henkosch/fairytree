/* An effect, a brightness or both on a tree for a moment: a party when the door bell rings, less light during a film.
 * It lies over what is on and changes nothing of it: the show, its turns, the timetable and what is kept in files go on
 * below. So nobody has to note what was before, or to put anything back. What that means in every case is in
 * docs/contracts/player.md, "For a moment".
 *
 * There may be several, one over the other: a bell during a film.
 */
import { now } from '../shared/node/clock.js';
import { Refused } from './http.js';

export const LONGEST_S = 3600;
export const isMomentLength = seconds => Number.isInteger(seconds) && seconds >= 1 && seconds <= LONGEST_S;

/**
 * show, lights, program   of this tree (show.js, brightness.js, program.js)
 * isMeasuring(id)         whether a show is a pattern for measuring
 * mayStay(id, params)     whether a show is there and may be seen with these settings
 * clock                   so tests can bring their own
 */
export function openMoments({ show, lights, program, isMeasuring, mayStay, clock = now }) {
  /** Those that are not over, the upper ones last: { number, id, params, start, brightness, until }. Without an `id` or
   * a `brightness` one says nothing about it. Each ends before those below it, or it would hide nothing any more. */
  let all = [];
  let latest = 0;                        // the number of the last one that began
  let timer = null;

  const hasEffect = one => one.id !== undefined;
  /** Shows what is left of them, and looks again when the uppermost is over. */
  function follow() {
    clearTimeout(timer);
    const top = all.at(-1), effect = all.findLast(hasEffect);
    program.pauseTurns(!!effect);
    lights.cover(all.findLast(one => one.brightness !== undefined)?.brightness ?? null);
    show.cover(effect ?? null);
    if (top) timer = setTimeout(dropOver, Math.max(0, 1000 * (top.until - clock())));
  }
  function keepOnly(isLeft) {
    const left = all.filter(isLeft);
    if (left.length === all.length) return;
    all = left;
    follow();
  }
  function dropOver() {
    const time = clock();
    // A timer may be a little early.
    if (all.at(-1)?.until > time) follow();
    else keepOnly(one => one.until > time);
  }
  const end = () => keepOnly(() => false);
  // The pattern of a scan is filmed: nothing may lie over it.
  show.onChange(() => {
    if (all.length && isMeasuring(show.get().id)) end();
  });

  /** The same effect goes on where it is, also under a second ring of the bell. */
  function startOf(id, from) {
    if (from !== undefined) return from;
    const effect = all.findLast(hasEffect) ?? { id: show.get().id, start: show.start() };
    return effect.id === id ? effect.start : clock();
  }

  return {
    /** `id` may be missing, and `brightness`, too. `from`: in step with other trees, which began then. */
    begin({ id, params = {}, brightness, seconds, from }) {
      if (isMeasuring(show.get().id)) throw new Refused(409, 'measuring');
      const until = clock() + seconds, isDarkBelow = show.get().id === null;
      const one = {
        number: ++latest, until,
        ...(id !== undefined && { id, params, start: startOf(id, from) }),
        brightness: brightness ?? (isDarkBelow ? program.dimNow() : undefined),
      };
      all = [...all.filter(other => other.until > until), one];
      follow();
    },
    /** Which effect is meant if nobody said one, { id, params }: with lights that are off what was on last, and
     * otherwise what is on, so nothing has to be said about it. */
    meant: () => (show.asSeen().id === null ? show.last() : {}),
    /** The number of the latest one, for makeWay. */
    latest: () => latest,
    /** Somebody chose what is on. Those with an effect are over, if they had begun by then: up to that number. */
    makeWay: (upTo = latest) => keepOnly(one => !hasEffect(one) || one.number > upTo),
    /** Somebody set the brightness: it holds now, and nothing covers it. */
    dimmed() {
      if (!all.some(one => one.brightness !== undefined)) return;
      all = all.map(one => ({ ...one, brightness: undefined })).filter(hasEffect);
      follow();
    },
    end,
    /** Effects have changed, or nothing may flash from now on. */
    check: () => keepOnly(one => !hasEffect(one) || mayStay(one.id, one.params)),
    /** Whether an effect is covered. */
    isCovering: () => all.some(hasEffect),
    /** For the page. */
    state() {
      if (!all.length) return null;
      return { left_s: Math.max(0, Math.ceil(all.at(-1).until - clock())), covers: all.some(hasEffect) };
    },
    close: () => clearTimeout(timer),
  };
}
