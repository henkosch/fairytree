/* Where one is on the page (web/app/shell/trail.js), with a history made up like a browser's. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { pause } from './help/wait.js';

let entries = [null];
let at = 0;
const listeners = [];
globalThis.addEventListener = (name, f) => listeners.push(f);
const jump = to => {
  if (to < 0 || to >= entries.length) return;
  setTimeout(() => {
    at = to;
    listeners.forEach(f => f());
  }, 5);
};
globalThis.history = {
  get state() {
    return entries[at];
  },
  // A browser keeps a copy, so what is in there has to be plain data.
  pushState(state) {
    entries.splice(++at, Infinity, structuredClone(state));
  },
  replaceState(state) {
    entries[at] = structuredClone(state);
  },
  back: () => jump(at - 1),
  forward: () => jump(at + 1),
};
const { INSIDE, openTrail } = await import('../web/app/shell/trail.js');
const rest = () => pause(40);
const name = ({ place, open, sheet }) => place + (open ? '/' + open : '') + (sheet ? '+' + sheet : '');
/** A page of its own for every test; with `loaded` the same one, loaded again. */
function page({ loaded = false, panel = () => {} } = {}) {
  listeners.length = 0;
  if (!loaded) {
    entries = [null];
    at = 0;
  }
  const shown = [];
  const trail = openTrail(async (now, before, how) => {
    shown.push(name(now) + (how.again ? ' again' : '') + (how.wish ? ` wish ${how.wish}` : ''));
    if (now.place !== before.place || now.open !== before.open) panel(trail, now);
  });
  return { trail, shown, is: () => name(trail.now) };
}

test('every place remembers what was open in it', async () => {
  const { trail, shown, is } = page();
  await trail.go('mine');
  await trail.go('mine', { open: 'code', wish: 'mine.js' });
  await trail.go('plan');
  assert.deepEqual([is(), trail.openIn('mine'), trail.openIn('settings')], ['plan', 'code', null]);
  await trail.go('mine');
  assert.deepEqual([is(), shown.at(-1)], ['mine/code', 'mine/code again'], 'as it was left');
  // To the root: from now on that is where it was left.
  trail.up();
  await rest();
  await trail.go('effects');
  await trail.go('mine');
  assert.equal(is(), 'mine');
});

test('back goes to what one saw before, the link goes up', async () => {
  const { trail, shown, is } = page();
  await trail.go('mine');
  await trail.go('mine', { open: 'lab' });
  // Here up is where one came from: it is the same step.
  trail.up();
  trail.up();
  await rest();
  assert.deepEqual([is(), at, entries.length], ['mine', 1, 3], 'asked twice at once it is one step');
  history.back();
  await rest();
  assert.deepEqual([is(), at], ['effects', 0]);

  // From a card straight into the lab: up is the list, back the cards.
  await trail.go('mine', { open: 'lab', wish: 'r-1' });
  trail.up();
  await rest();
  assert.deepEqual([is(), shown.at(-1)], ['mine', 'mine again']);
  history.back();
  await rest();
  assert.equal(is(), 'mine/lab');
  history.back();
  await rest();
  assert.equal(is(), 'effects');
  history.forward();
  await rest();
  assert.equal(is(), 'mine/lab');
});

test('what lies on the picture leaves the rest alone', async () => {
  const { trail, is } = page();
  await trail.go('mine', { open: 'code' });
  await trail.sheet('tree');
  assert.equal(is(), 'mine/code+tree');
  history.back();
  await rest();
  assert.equal(is(), 'mine/code', 'back closes it');
  await trail.sheet('tree');
  await trail.sheet('tune');
  assert.deepEqual([is(), at], ['mine/code+tune', 2], 'one takes the place of the other');
  trail.sheet(null);
  await rest();
  assert.deepEqual([is(), at], ['mine/code', 1]);
  // On a wide screen it may stay while one goes on beside it.
  await trail.sheet('tree');
  await trail.go('plan', { sheet: 'tree' });
  trail.sheet(null);
  await rest();
  assert.equal(is(), 'plan');
  history.back();
  await rest();
  assert.equal(is(), 'mine/code+tree');
});

test('a panel goes in by itself, and leaving that is its own business', async () => {
  const ups = [];
  let goesIn = true;
  const { trail, shown, is } = page({
    panel: (its, now) => {
      if (now.open === INSIDE && goesIn) its.inside(() => ups.push('again'));
    },
  });
  await trail.go('plan');
  trail.inside(() => ups.push('first'));
  trail.inside(() => ups.push('drawn anew'));
  const drawn = shown.length;
  await trail.sheet('tree');
  trail.sheet(null);
  await rest();
  assert.equal(is(), 'plan/>', 'a sheet does not disturb it');
  trail.up();
  await rest();
  assert.deepEqual(
    [ups, is(), shown.slice(drawn)],
    [['drawn anew'], 'plan', ['plan/>+tree again', 'plan/> again']],
    'the panel itself goes up',
  );
  trail.inside(() => ups.push('second'));
  await trail.go('mine');
  await trail.go('plan');
  assert.equal(is(), 'plan/>', 'and is remembered inside, too');
  trail.up();
  await rest();
  assert.equal(ups.at(-1), 'again');
  // What it was in is not there any more.
  trail.inside(() => {});
  await trail.go('mine');
  goesIn = false;
  await trail.go('plan');
  await rest();
  assert.equal(is(), 'plan');
});

test('loaded again one is where one was, and the other places have not forgotten either', async () => {
  const before = page();
  await before.trail.go('settings', { open: 'scan' });
  await before.trail.go('mine', { open: 'code' });
  await before.trail.sheet('tree');
  const { trail, shown, is } = page({ loaded: true });
  await trail.again();
  assert.deepEqual([is(), shown], ['mine/code', ['mine/code again']], 'without the sheet');
  assert.equal(trail.openIn('settings'), 'scan');
  history.back();
  await rest();
  history.back();
  await rest();
  assert.equal(is(), 'settings/scan');
});

test('whoever taps faster than a panel loads ends where they tapped last', async () => {
  const { trail, shown, is } = page();
  trail.go('mine');
  trail.go('settings', { open: 'scan' });
  await trail.go('plan');
  assert.deepEqual([is(), shown], ['plan', ['plan']], 'and nothing else is opened on the way');
  // An address with another hash has no state: that is the cards.
  entries.push(null);
  jump(entries.length - 1);
  await rest();
  assert.equal(is(), 'effects');
});
