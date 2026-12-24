/* Where one is on the page (frontend/shell/trail.js), with a history made up like a browser's. */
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
const { insideOf, isInside, openTrail, toolOf } = await import('../frontend/shell/trail.js');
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
  await trail.goBackTo('mine');
  await trail.go('mine', { open: 'code', wish: 'mine.js' });
  await trail.goBackTo('plan');
  assert.equal(is(), 'plan');
  assert.equal(trail.openIn('mine'), 'code');
  assert.equal(trail.openIn('settings'), null);
  await trail.goBackTo('mine');
  // As it was left.
  assert.equal(is(), 'mine/code');
  assert.equal(shown.at(-1), 'mine/code again');
  // To the root: from now on that is where it was left.
  trail.up();
  await rest();
  await trail.goBackTo('effects');
  await trail.goBackTo('mine');
  assert.equal(is(), 'mine');
});

test('back goes to what one saw before, the link goes up', async () => {
  const { trail, shown, is } = page();
  await trail.goBackTo('mine');
  await trail.go('mine', { open: 'lab' });
  // Here up is where one came from: it is the same step.
  trail.up();
  trail.up();
  await rest();
  // Asked twice at once it is one step.
  assert.equal(is(), 'mine');
  assert.equal(at, 1);
  assert.equal(entries.length, 3);
  history.back();
  await rest();
  assert.equal(is(), 'effects');
  assert.equal(at, 0);

  // From a card straight into the lab: up is the list, back the cards.
  await trail.go('mine', { open: 'lab', wish: 'r-1' });
  trail.up();
  await rest();
  assert.equal(is(), 'mine');
  assert.equal(shown.at(-1), 'mine again');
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
  // One takes the place of the other.
  assert.equal(is(), 'mine/code+tune');
  assert.equal(at, 2);
  trail.sheet(null);
  await rest();
  assert.equal(is(), 'mine/code');
  assert.equal(at, 1);
  // On a wide screen it may stay while one goes on beside it.
  await trail.sheet('tree');
  await trail.goBackTo('plan', { sheet: 'tree' });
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
      if (isInside(now.open) && goesIn) its.inside(() => ups.push('again'));
    },
  });
  await trail.goBackTo('plan');
  trail.inside(() => ups.push('first'));
  trail.inside(() => ups.push('drawn anew'));
  const drawn = shown.length;
  await trail.sheet('tree');
  trail.sheet(null);
  await rest();
  assert.equal(is(), 'plan/>', 'a sheet does not disturb it');
  trail.up();
  await rest();
  // The panel itself goes up.
  assert.deepEqual(ups, ['drawn anew']);
  assert.equal(is(), 'plan');
  assert.deepEqual(shown.slice(drawn), ['plan/>+tree again', 'plan/> again']);
  trail.inside(() => ups.push('second'));
  await trail.goBackTo('mine');
  await trail.goBackTo('plan');
  assert.equal(is(), 'plan/>', 'and is remembered inside, too');
  trail.up();
  await rest();
  assert.equal(ups.at(-1), 'again');
  // What it was in is not there any more.
  trail.inside(() => {});
  await trail.goBackTo('mine');
  goesIn = false;
  await trail.goBackTo('plan');
  await rest();
  assert.equal(is(), 'plan');
});

test('a tool can go in one step, too: up leads through it to the place', async () => {
  const ups = [];
  const { trail, is } = page({
    panel: (its, now) => {
      if (isInside(now.open)) its.inside(() => ups.push('to the list'));
    },
  });
  await trail.goBackTo('plan');
  // Straight to one of the groups: the list is above it, and "back" is still where one came from.
  await trail.go('effects', { open: insideOf('groups'), wish: 'g-1' });
  assert.equal(is(), 'effects/groups>');
  assert.equal(toolOf(trail.now.open), 'groups');
  trail.up();
  assert.deepEqual(ups, ['to the list']);
  assert.equal(is(), 'effects/groups');
  trail.up();
  assert.equal(is(), 'effects');
  await trail.goBackTo('mine');
  await trail.go('effects', { open: 'groups' });
  await trail.goBackTo('mine');
  await trail.goBackTo('effects');
  assert.equal(is(), 'effects', 'the cards, whatever was open in front of them');
});

test('the groups were a place of their own once: a page that was left there finds them', async () => {
  for (const [open, now] of [[null, 'effects/groups'], ['>', 'effects/groups>']]) {
    page();
    entries = [{ place: 'groups', open, sheet: null, kept: {} }];
    assert.equal(page({ loaded: true }).is(), now);
  }
});

test('loaded again one is where one was, and the other places have not forgotten either', async () => {
  const before = page();
  await before.trail.go('settings', { open: 'scan' });
  await before.trail.go('mine', { open: 'code' });
  await before.trail.sheet('tree');
  const { trail, shown, is } = page({ loaded: true });
  await trail.again();
  // Without the sheet.
  assert.equal(is(), 'mine/code');
  assert.deepEqual(shown, ['mine/code again']);
  assert.equal(trail.openIn('settings'), 'scan');
  history.back();
  await rest();
  history.back();
  await rest();
  assert.equal(is(), 'settings/scan');
});

test('whoever taps faster than a panel loads ends where they tapped last', async () => {
  const { trail, shown, is } = page();
  trail.goBackTo('mine');
  trail.go('settings', { open: 'scan' });
  await trail.goBackTo('plan');
  // And nothing else is opened on the way.
  assert.equal(is(), 'plan');
  assert.deepEqual(shown, ['plan']);
  // An address with another hash has no state: that is the cards.
  entries.push(null);
  jump(entries.length - 1);
  await rest();
  assert.equal(is(), 'effects');
});
