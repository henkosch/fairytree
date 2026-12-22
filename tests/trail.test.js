/* The steps in the browser's history (web/app/trail.js), with a history made up like a browser's. */
import assert from 'node:assert/strict';
import test from 'node:test';

const entries = [null]; let at = 0; const listeners = [];
globalThis.addEventListener = (name, f) => listeners.push(f);
const jump = to => { if (to < 0 || to >= entries.length) return; setTimeout(() => { at = to; listeners.forEach(f => f()); }, 5); };
globalThis.history = {
  get state() { return entries[at]; },
  pushState(state) { entries.splice(++at, Infinity, state); }, replaceState(state) { entries[at] = state; },
  go: n => jump(at + n), back: () => jump(at - 1), forward: () => jump(at + 1),
};
const { openTrail } = await import('../web/app/trail.js');
const rest = () => new Promise(r => setTimeout(r, 40));
/** A page of its own for every test. */
const page = show => { listeners.length = 0; entries.splice(0, Infinity, null); at = 0; return openTrail(show); };

test('every place and tool is a step back, and only the cards leave the page', async () => {
  const shown = [];
  const trail = page(async (steps, how = {}) => { shown.push(steps.join('/') + (how.again ? ' again' : '')); });
  await trail.go(['mine']); await trail.go(['mine', 'lab'], { wish: 1 });
  assert.deepEqual([entries.map(e => e?.steps.join('/')), at], [[undefined, 'mine', 'mine/lab'], 2]);
  history.back(); await rest();
  assert.deepEqual([shown.at(-1), trail.steps], ['mine again', ['mine']]);
  // From one place to another: one step stays one step.
  await trail.go(['settings']);
  assert.deepEqual([entries.map(e => e?.steps.join('/')), at], [[undefined, 'settings'], 1]);
  await trail.go(['mine', 'code']);
  await trail.go([]);
  assert.deepEqual([at, trail.steps, shown.at(-1)], [0, [], '']);
  history.forward(); await rest(); history.forward(); await rest();
  assert.deepEqual(trail.steps, ['mine', 'code'], 'forward works, too');
  await trail.go([]);
});

test('a panel goes in by itself, and "back" is for it first', async () => {
  const shown = [], ups = [];
  const trail = page(async steps => { shown.push(steps.join('/')); });
  await trail.go(['plan']); trail.inside(() => ups.push('up')); trail.inside(() => ups.push('drawn again'));
  assert.deepEqual([trail.isInside, at], [true, 2]);
  trail.up(); trail.up(); await rest();
  assert.deepEqual([ups, trail.isInside], [['drawn again'], false], 'asked twice at once it is one step');
  // Something on top of it: coming back the panel did not go in again, so that step is gone.
  trail.inside(() => ups.push('no')); await trail.go([...trail.all(), 'tree']);
  history.back(); await rest();
  assert.deepEqual([trail.steps, trail.isInside, shown.at(-1)], [['plan'], false, 'plan']);
  history.back(); await rest(); await rest();
  assert.deepEqual([trail.steps, at], [[], 0], 'and is passed over');
});

test('whoever taps faster than the browser goes ends where they tapped last', async () => {
  const shown = [], trail = page(async steps => { await rest(); shown.push(steps.join('/')); });
  trail.go(['mine']); trail.go(['settings', 'scan']); await trail.go(['plan']);
  assert.deepEqual([trail.steps, at, shown.at(-1)], [['plan'], 1, 'plan']);
});
