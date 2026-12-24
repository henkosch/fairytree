/* Where one is on the page (frontend/shell/navigation.js), with a history made up like a browser's. */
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
const { insideOf, isInside, openNavigation, toolOf } = await import('../frontend/shell/navigation.js');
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
  const navigation = openNavigation(async (now, before, how) => {
    shown.push(name(now) + (how.again ? ' again' : '') + (how.wish ? ` wish ${how.wish}` : ''));
    if (now.place !== before.place || now.open !== before.open) panel(navigation, now);
  });
  return { navigation, shown, is: () => name(navigation.now) };
}

test('every place remembers what was open in it', async () => {
  const { navigation, shown, is } = page();
  await navigation.goBackTo('mine');
  await navigation.go('mine', { open: 'code', wish: 'mine.js' });
  await navigation.goBackTo('plan');
  assert.equal(is(), 'plan');
  assert.equal(navigation.openIn('mine'), 'code');
  assert.equal(navigation.openIn('settings'), null);
  await navigation.goBackTo('mine');
  // As it was left.
  assert.equal(is(), 'mine/code');
  assert.equal(shown.at(-1), 'mine/code again');
  // To the root: from now on that is where it was left.
  navigation.up();
  await rest();
  await navigation.goBackTo('effects');
  await navigation.goBackTo('mine');
  assert.equal(is(), 'mine');
});

test('back goes to what one saw before, the link goes up', async () => {
  const { navigation, shown, is } = page();
  await navigation.goBackTo('mine');
  await navigation.go('mine', { open: 'lab' });
  // Here up is where one came from: it is the same step.
  navigation.up();
  navigation.up();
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
  await navigation.go('mine', { open: 'lab', wish: 'r-1' });
  navigation.up();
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
  const { navigation, is } = page();
  await navigation.go('mine', { open: 'code' });
  await navigation.sheet('tree');
  assert.equal(is(), 'mine/code+tree');
  history.back();
  await rest();
  assert.equal(is(), 'mine/code', 'back closes it');
  await navigation.sheet('tree');
  await navigation.sheet('tune');
  // One takes the place of the other.
  assert.equal(is(), 'mine/code+tune');
  assert.equal(at, 2);
  navigation.sheet(null);
  await rest();
  assert.equal(is(), 'mine/code');
  assert.equal(at, 1);
  // On a wide screen it may stay while one goes on beside it.
  await navigation.sheet('tree');
  await navigation.goBackTo('plan', { sheet: 'tree' });
  navigation.sheet(null);
  await rest();
  assert.equal(is(), 'plan');
  history.back();
  await rest();
  assert.equal(is(), 'mine/code+tree');
});

test('a panel goes in by itself, and leaving that is its own business', async () => {
  const ups = [];
  let goesIn = true;
  const { navigation, shown, is } = page({
    panel: (its, now) => {
      if (isInside(now.open) && goesIn) its.inside(() => ups.push('again'));
    },
  });
  await navigation.goBackTo('plan');
  navigation.inside(() => ups.push('first'));
  navigation.inside(() => ups.push('drawn anew'));
  const drawn = shown.length;
  await navigation.sheet('tree');
  navigation.sheet(null);
  await rest();
  assert.equal(is(), 'plan/>', 'a sheet does not disturb it');
  navigation.up();
  await rest();
  // The panel itself goes up.
  assert.deepEqual(ups, ['drawn anew']);
  assert.equal(is(), 'plan');
  assert.deepEqual(shown.slice(drawn), ['plan/>+tree again', 'plan/> again']);
  navigation.inside(() => ups.push('second'));
  await navigation.goBackTo('mine');
  await navigation.goBackTo('plan');
  assert.equal(is(), 'plan/>', 'and is remembered inside, too');
  navigation.up();
  await rest();
  assert.equal(ups.at(-1), 'again');
  // What it was in is not there any more.
  navigation.inside(() => {});
  await navigation.goBackTo('mine');
  goesIn = false;
  await navigation.goBackTo('plan');
  await rest();
  assert.equal(is(), 'plan');
});

test('a tool can go in one step, too: up leads through it to the place', async () => {
  const ups = [];
  const { navigation, is } = page({
    panel: (its, now) => {
      if (isInside(now.open)) its.inside(() => ups.push('to the list'));
    },
  });
  await navigation.goBackTo('plan');
  // Straight to one of the groups: the list is above it, and "back" is still where one came from.
  await navigation.go('effects', { open: insideOf('groups'), wish: 'g-1' });
  assert.equal(is(), 'effects/groups>');
  assert.equal(toolOf(navigation.now.open), 'groups');
  navigation.up();
  assert.deepEqual(ups, ['to the list']);
  assert.equal(is(), 'effects/groups');
  navigation.up();
  assert.equal(is(), 'effects');
  await navigation.goBackTo('mine');
  await navigation.go('effects', { open: 'groups' });
  await navigation.goBackTo('mine');
  await navigation.goBackTo('effects');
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
  await before.navigation.go('settings', { open: 'scan' });
  await before.navigation.go('mine', { open: 'code' });
  await before.navigation.sheet('tree');
  const { navigation, shown, is } = page({ loaded: true });
  await navigation.again();
  // Without the sheet.
  assert.equal(is(), 'mine/code');
  assert.deepEqual(shown, ['mine/code again']);
  assert.equal(navigation.openIn('settings'), 'scan');
  history.back();
  await rest();
  history.back();
  await rest();
  assert.equal(is(), 'settings/scan');
});

test('whoever taps faster than a panel loads ends where they tapped last', async () => {
  const { navigation, shown, is } = page();
  navigation.goBackTo('mine');
  navigation.go('settings', { open: 'scan' });
  await navigation.goBackTo('plan');
  // And nothing else is opened on the way.
  assert.equal(is(), 'plan');
  assert.deepEqual(shown, ['plan']);
  // An address with another hash has no state: that is the cards.
  entries.push(null);
  jump(entries.length - 1);
  await rest();
  assert.equal(is(), 'effects');
});
