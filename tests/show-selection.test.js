/* What somebody chooses on a tree: whoever chooses last wins, and what a browser is trying makes way. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openShowSelection } from '../server/playback/show-selection.js';
import { find } from '../effects/engine/catalogue/catalogue.js';

/** A tree that writes down what its parts are asked. */
function made({ shown = { id: 'disco', params: {} }, wouldFlash = async () => true, isHeldBack = true } = {}) {
  const asked = [];
  const note =
    name =>
    (...what) => {
      asked.push([name, ...what]);
      return true;
    };
  const scheduler = Object.fromEntries(
    ['pick', 'switchOn', 'switchOff', 'setRotation', 'next', 'setTimetable', 'follow', 'setBrightness', 'replace'].map(
      name => [name, note(name)],
    ),
  );
  const { setRotation } = scheduler;
  scheduler.setRotation = (on, group, isKept) => {
    isKept?.();
    return setRotation(on, group);
  };
  const tree = { shown };
  const live = { end: note('end'), calm: note('calm') };
  const received = {
    makeWay: () => {
      tree.madeWay = true;
    },
  };
  const show = { get: () => tree.shown, isHeldBack: () => isHeldBack, renewed: note('renewed') };
  const moments = { latest: () => 0, isCovering: () => false, makeWay() {}, end() {}, dimmed() {} };
  const selection = openShowSelection({ show, scheduler, live, received, moments, find, wouldFlash });
  return Object.assign(tree, { asked, selection, names: () => asked.map(([name]) => name) });
}

test('whatever somebody chooses ends an older choice, and what a browser is trying', () => {
  const ways = {
    'a show': tree => tree.chooseShow().put('sea', {}),
    'lights on': tree => tree.switchLights(true),
    'lights off': tree => tree.switchLights(false),
    turns: tree => tree.rotate(true, 'favourites'),
    next: tree => tree.next(),
    'the timetable again': tree => tree.followTimetable(),
  };
  for (const [name, choose] of Object.entries(ways)) {
    const tree = made();
    const { selection, asked } = tree;
    const { isLatest } = selection.chooseShow();
    assert.ok(isLatest(), name);
    choose(selection);
    assert.ok(!isLatest(), name);
    // Another light program plays on when the lights are switched on again: that is no show somebody chose.
    assert.equal(!!tree.madeWay, !name.startsWith('lights'), name);
    assert.deepEqual(asked[0], ['end', name === 'lights off' ? 'lights' : 'chosen'], name);
    assert.equal(asked.length, 2, name);
  }
});

test('what says nothing about the picture leaves a browser alone', () => {
  const { selection, names } = made();
  const { isLatest } = selection.chooseShow();
  selection.setBrightness(50);
  assert.ok(isLatest(), 'the brightness is no choice of a show');
  selection.rotate(false);
  assert.ok(!isLatest());
  selection.setTimetable({ on: false });
  assert.deepEqual(names(), ['setBrightness', 'setRotation', 'setTimetable']);
});

test('what is held back is checked: it goes if it flashes, unless something else is on by then', async () => {
  const flashing = made();
  await flashing.selection.checkHeldBack();
  assert.deepEqual(flashing.names(), ['replace']);

  const still = made({ wouldFlash: async () => false });
  await still.selection.checkHeldBack();
  assert.deepEqual(still.names(), ['renewed'], 'it is seen as it is meant');

  const broken = made({ wouldFlash: () => Promise.reject(new Error('broken')) });
  await broken.selection.checkHeldBack();
  assert.deepEqual(broken.names(), [], 'what cannot be checked just now stays held back');

  const changed = made();
  const checking = changed.selection.checkHeldBack();
  changed.shown = { id: 'sea', params: {} };
  await checking;
  assert.deepEqual(changed.names(), []);

  const free = made({ isHeldBack: false });
  await free.selection.checkHeldBack();
  assert.deepEqual(free.names(), []);

  const closed = made();
  const last = closed.selection.checkHeldBack();
  closed.selection.close();
  await last;
  assert.deepEqual(closed.names(), [], 'a closed tree puts nothing in its place');
});
