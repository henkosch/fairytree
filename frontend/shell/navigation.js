/* Where one is on the page, and the browser's history of it.
 *
 *   place   the lit one of the four; what stands beside the tree is always its own
 *   open    what is open in it: a tool, or null. INSIDE after it, or alone, is one step
 *           further, which the panel makes by itself (a group, an entry)
 *   sheet   what is in the sheet: the choice of the tree, the colours, or null. After a
 *           colon the show whose colours they are, if they were asked for at its card
 *
 * Every place remembers what was open in it; only the effects always begin with the
 * cards, for nobody has anything unfinished there. "Back" goes to what one saw before,
 * the link at the top goes up; where both are the same it is one step.
 *
 * `show(now, before, how)` puts it on the screen; `how` is { wish, again }: what to
 * begin with, and whether it goes on as it was left.
 */
const INSIDE = '>';
/** One step into a tool, or into the page of the place without one. */
export const insideOf = tool => (tool ?? '') + INSIDE;
export const isInside = open => !!open?.endsWith(INSIDE);
/** The tool that is open, however far one is in it; null for the page of the place. */
export const toolOf = open => (isInside(open) ? open.slice(0, -INSIDE.length) : open) || null;
/** One step up from there: out of the panel's own step, or else to the page of the place. */
const above = open => (isInside(open) ? toolOf(open) : null);

const START = { place: 'effects', open: null, sheet: null };
const same = (a, b) => !!a && !!b && a.place === b.place && a.open === b.open && a.sheet === b.sheet;
/** Where an entry of the history leads. The groups were a place of their own before they came to the effects. */
function pick({ place, open = null, sheet = null }) {
  if (place === 'groups') return { place: 'effects', open: isInside(open) ? insideOf('groups') : 'groups', sheet };
  return { place, open, sheet };
}
const PATIENCE_MS = 700; // a browser that has nothing to go back to says nothing

export function openNavigation(show) {
  let now = START;
  let kept = {};
  let inner = null;
  let leaving = 0;
  let line = Promise.resolve();
  let drawn = START;
  // Loaded again: where one was, but nothing on the picture.
  if (typeof history.state?.place === 'string') {
    now = { ...pick(history.state), sheet: null };
    kept = history.state.kept ?? {};
    history.replaceState({ ...history.state, sheet: null }, '');
  }

  function put(next) {
    now = next;
    kept = { ...kept, [now.place]: now.place === START.place ? null : now.open };
  }
  function push(next) {
    const before = now;
    put(next);
    history.scrollRestoration = 'manual'; // we scroll back ourselves
    history.pushState({ ...now, kept, before }, '');
  }
  function replace(next) {
    put(next);
    history.replaceState({ ...now, kept, before: history.state?.before }, '');
  }
  /** One after the other, for a panel may still be loading; what is no longer wanted by then is left out. */
  function draw(how = {}) {
    const next = now;
    return (line = line
      .then(async () => {
        if (next !== now && !how.wish) return;
        const before = drawn;
        drawn = next;
        await show(next, before, how);
        // The panel did not go in again by itself.
        if (now === next && isInside(now.open) && !inner) {
          replace({ ...now, open: above(now.open) });
          drawn = now;
        }
      })
      .catch(e => console.error(e)));
  }
  /** To where one could also get with "back": then it is that step. */
  function leave(next, otherwise, how) {
    if (leaving) return;
    if (same(history.state?.before, next)) {
      leaving = setTimeout(() => {
        leaving = 0;
      }, PATIENCE_MS);
      return history.back();
    }
    otherwise(next);
    arrive(next, how);
  }
  /** `now` is there already; what has to change on the screen? */
  function arrive(next, how = { again: true }) {
    if (inner && isInside(drawn.open) && same({ ...drawn, open: above(drawn.open) }, next)) {
      const up = inner;
      inner = null;
      drawn = next;
      return up();
    }
    if (drawn.place !== next.place || drawn.open !== next.open) inner = null;
    return draw(how);
  }
  function goTo(next, { wish, again }) {
    if (!same(next, now)) push(next);
    else if (!wish) return Promise.resolve();
    inner = null;
    return draw({ wish, again });
  }
  addEventListener('popstate', () => {
    clearTimeout(leaving);
    leaving = 0;
    // An address with another hash has no state of its own.
    const next = typeof history.state?.place === 'string' ? pick(history.state) : START;
    put(next);
    arrive(next);
  });

  return {
    get now() {
      return now;
    },
    /** What was left open in a place. */
    openIn: place => (place === now.place ? now.open : (kept[place] ?? null)),
    /** To a place, and there to `open`: a tool, or null. A sheet stays only if `sheet` says so. */
    go: (place, { open, wish, sheet = null }) => goTo({ place, open, sheet }, { wish, again: false }),
    /** To a place as it was left. */
    goBackTo(place, { sheet = null } = {}) {
      const open = kept[place] ?? null;
      return goTo({ place, open, sheet }, { again: open !== null });
    },
    /** One step up, at last to the root of the place. */
    up() {
      if (now.open !== null) leave({ ...now, open: above(now.open) }, push);
    },
    /** A panel goes one step in: `up` is called when somebody leaves it again. */
    inside(up) {
      inner = up;
      if (!isInside(now.open)) {
        push({ ...now, open: insideOf(now.open) });
        drawn = now;
      }
    },
    /** Puts something on the picture, or takes it away with null. What is beside the tree stays. */
    sheet(id) {
      if (id === now.sheet) return;
      if (id === null) return leave({ ...now, sheet: null }, replace);
      if (now.sheet === null) push({ ...now, sheet: id });
      else replace({ ...now, sheet: id });
      return draw({ again: true });
    },
    /** The same once more: at the start, in another language, or for another tree. */
    again(how = { again: true }) {
      inner = null;
      return draw({ ...how, anew: true });
    },
  };
}
