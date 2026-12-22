/* What is open beside the tree, as steps in the browser's history: none for the
 * cards, one for a place like the settings, two for a tool opened from there. So
 * "back" on a phone goes up one step, and leaves the page only from the cards.
 *
 * `show(steps, how)` puts the last one on the screen; `how` is { wish, again }.
 */
const INSIDE = '>';              // a step a panel makes by itself, such as one group of the list
const same = (a, b) => a.join() === b.join();
const PATIENCE_MS = 700;         // a browser that has nothing to go back to says nothing

export function openTrail(show) {
  let steps = [], inner = null, expected = null, climbing = false, line = Promise.resolve();
  if (history.state?.steps) history.replaceState(null, '');        // loaded again: nothing is open now
  /** One after the other: going back takes a moment, and a panel may still be loading. */
  const queue = act => { line = line.then(act).catch(e => console.error(e)); return line; };
  const back = n => new Promise(done => {
    const mine = expected = () => { if (expected === mine) expected = null; done(); };
    history.go(-n); setTimeout(mine, PATIENCE_MS);
  });
  function push(next) {
    history.scrollRestoration = 'manual';                          // we scroll back ourselves
    history.pushState({ steps: next }, ''); steps = next;
  }
  async function arrive(next) {
    if (same(next, steps)) return next.length ? history.back() : undefined;      // a step that was left over
    const up = same([...next, INSIDE], steps) ? inner : null;
    steps = next; inner = null;
    if (up) return up();
    await show(steps.filter(s => s !== INSIDE), { again: true });
    // The panel did not go in again.
    if (steps.at(-1) === INSIDE && !inner) { steps = steps.slice(0, -1); history.replaceState({ steps }, ''); }
  }
  addEventListener('popstate', () => { if (expected) return expected(); queue(() => arrive(history.state?.steps ?? [])); });

  return {
    /** The ids of what is open, the last one on the screen. */
    get steps() { return steps.filter(s => s !== INSIDE); },
    get isInside() { return steps.at(-1) === INSIDE; },
    go: (next, how = {}) => queue(async () => {
      let kept = 0;
      while (kept < steps.length && steps[kept] === next[kept]) kept++;
      inner = null;
      if (steps.length > kept) { await back(steps.length - kept); steps = steps.slice(0, kept); }
      while (steps.length < next.length) push(next.slice(0, steps.length + 1));
      await show(next.filter(s => s !== INSIDE), how);
    }),
    /** The same once more: in another language, or for another tree. */
    again: (how = { again: true }) => queue(() => { inner = null; return show(steps.filter(s => s !== INSIDE), how); }),
    /** A panel goes one step in: the next "back" calls `up` instead of closing it. */
    inside(up) { inner = up; if (steps.at(-1) !== INSIDE) push([...steps, INSIDE]); },
    /** One step back, as the browser's button would. Asked twice meanwhile it is still one. */
    up() {
      if (climbing || !steps.length) return;
      climbing = true;
      queue(async () => { const next = steps.slice(0, -1); try { await back(1); } finally { climbing = false; } await arrive(next); });
    },
    /** All steps, to put another one on top of them. */
    all: () => steps,
  };
}
