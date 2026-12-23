/* Where one is on the page, and the browser's history of it.
 *
 *   place   the lit one of the four; what stands beside the tree is always its own
 *   open    what is open in it, one level at most: a tool, INSIDE for a step the
 *           panel makes by itself (a group, an entry), or null
 *   sheet   what is in the sheet: the choice of the tree, the colours, or null. After a
 *           colon the show whose colours they are, if they were asked for at its card
 *
 * Every place remembers what was open in it. "Back" goes to what one saw before,
 * the link at the top goes up; where both are the same it is one step.
 *
 * `show(now, before, how)` puts it on the screen; `how` is { wish, again }: what to
 * begin with, and whether it goes on as it was left.
 */
export const INSIDE = '>';
const START = { place: 'effects', open: null, sheet: null };
const same = (a, b) => !!a && !!b && a.place === b.place && a.open === b.open && a.sheet === b.sheet;
const pick = ({ place, open = null, sheet = null }) => ({ place, open, sheet });
const PATIENCE_MS = 700; // a browser that has nothing to go back to says nothing

export function openTrail(show) {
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
    kept = { ...kept, [now.place]: now.open };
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
        if (now === next && now.open === INSIDE && !inner) {
          replace({ ...now, open: null });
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
    if (inner && drawn.open === INSIDE && same({ ...drawn, open: null }, next)) {
      const up = inner;
      inner = null;
      drawn = next;
      return up();
    }
    if (drawn.place !== next.place || drawn.open !== next.open) inner = null;
    return draw(how);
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
    /** To a place: to what was left open there, or to `open`. A sheet stays only if `sheet` says so. */
    go(place, { open, wish, sheet = null } = {}) {
      const next = { place, open: open === undefined ? (kept[place] ?? null) : open, sheet };
      const again = open === undefined && next.open !== null;
      if (!same(next, now)) push(next);
      else if (!wish) return Promise.resolve();
      inner = null;
      return draw({ wish, again });
    },
    /** To the root of the place. */
    up() {
      if (now.open !== null) leave({ ...now, open: null }, push);
    },
    /** A panel goes one step in: `up` is called when somebody leaves it again. */
    inside(up) {
      inner = up;
      if (now.open !== INSIDE) {
        push({ ...now, open: INSIDE });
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
