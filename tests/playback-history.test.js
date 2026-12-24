/* Back and forward among what was on the screen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { element } from './help/fake-page.js';
import { pause } from './help/wait.js';
import { minutes, openPlaybackHistory } from '../frontend/shell/playback-history.js';

const step = (key, more = {}) => ({ key, ...more });
const any = () => true;
const walked = (...keys) => {
  const past = openPlaybackHistory(null);
  for (const key of keys) past.record(step(key));
  return past;
};
const back = (past, usable = any) => {
  const i = past.find(-1, usable);
  if (i >= 0) past.go(i);
  return past.now?.key;
};
const ahead = (past, usable = any) => {
  const i = past.find(1, usable);
  if (i >= 0) past.go(i);
  return past.now?.key;
};

test('back and forward, and a new step takes the place of those one went back from', () => {
  const past = walked('a', 'b', 'c');
  assert.equal(back(past), 'b');
  assert.equal(back(past), 'a');
  assert.equal(back(past), 'a');
  assert.equal(ahead(past), 'b');
  assert.equal(ahead(past), 'c');
  assert.equal(ahead(past), 'c');
  back(past);
  back(past);
  past.record(step('d'));
  assert.equal(past.length, 2);
  assert.equal(ahead(past), 'd');
  assert.equal(back(past), 'a');
  // The one that comes next anyway is no new way.
  const same = walked('a', 'b', 'c');
  back(same);
  back(same);
  same.record(step('b'));
  assert.equal(same.length, 3);
  assert.equal(ahead(same), 'c');
  assert.equal(openPlaybackHistory(null).now, null);
  assert.equal(openPlaybackHistory(null).find(-1, any), -1);
});

test('whatever is changed in a piece of work, it is one step', () => {
  const past = walked('candles');
  for (let i = 0; i < 100; i++) past.record(step('code 1', { text: `version ${i}` }));
  past.record(step('aurora', { params: {} }));
  past.record(step('aurora', { params: { low_s: 5 } }));
  assert.equal(past.length, 3);
  assert.deepEqual(past.now.params, { low_s: 5 });
  back(past);
  assert.equal(past.now.text, 'version 99', 'as it was last');
});

test('what is gone or not allowed is skipped, both ways', () => {
  const past = walked('a', 'gone', 'gone too', 'b');
  const usable = s => !s.key.startsWith('gone');
  assert.equal(back(past, usable), 'a');
  assert.equal(ahead(past, usable), 'b');
  assert.equal(walked('gone', 'b').find(-1, usable), -1);
});

test('saved under a name it is the same step, and the same thing twice in a row is one', () => {
  const past = walked('candles', 'new Mine');
  past.rename(step('r-1'));
  assert.equal(past.length, 2);
  assert.equal(back(past), 'candles');
  assert.equal(ahead(past), 'r-1');
  const removed = walked('aurora', 'p-1', 'aurora', 'b');
  back(removed);
  back(removed);
  removed.rename(step('aurora'));
  assert.equal(removed.length, 2);
  assert.equal(removed.at, 0);
  assert.equal(ahead(removed), 'b');
  const empty = openPlaybackHistory(null);
  empty.rename(step('x'));
  assert.equal(empty.now.key, 'x');
});

test('a closed editor gives the screen back: that is a step back, and forward leads to the program again', () => {
  const past = walked('candles', 'code 1');
  past.returned(step('candles'));
  assert.equal(past.length, 2);
  assert.equal(past.at, 0);
  assert.equal(ahead(past), 'code 1');
  past.returned(step('aurora')); // the tree went on to something else meanwhile
  assert.equal(past.length, 3);
  assert.equal(past.now.key, 'aurora');
});

test('fifty steps are kept, also over a reload, and nothing damaged does harm', () => {
  let kept;
  const past = openPlaybackHistory(null, now => {
    kept = JSON.parse(JSON.stringify(now));
  });
  for (let i = 0; i < 70; i++) past.record(step('s' + i));
  back(past);
  const again = openPlaybackHistory(kept);
  assert.equal(again.length, 50);
  assert.equal(again.now.key, 's68');
  assert.equal(ahead(again), 's69');
  for (const bad of [
    'x',
    5,
    [],
    { list: 'x' },
    { list: [null, {}, 5], at: 2 },
    { list: [step('a')], at: 'x' },
    { list: [step('a')], at: 99 },
    { list: [step('a')], at: -4 },
  ]) {
    const one = openPlaybackHistory(bad);
    one.record(step('b'));
    assert.equal(one.now.key, 'b', JSON.stringify(bad));
  }
});

test('minutes', () =>
  assert.deepEqual([100, 59.6, 5, 0, -3, 3600].map(minutes), ['1:40', '1:00', '0:05', '0:00', '0:00', '60:00']));

// ------------------------------------------------------- what counts as one step
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= { hidden: false, addEventListener() {}, documentElement: {} };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { need, t: text } = await import('../frontend/ui/i18n.js');
const { titleOf } = await import('../frontend/ui/names.js');
const { openPlaybackButtons } = await import('../frontend/shell/playback-buttons.js');
const { isSaved, stepOf } = await import('../frontend/shell/history-steps.js');
const { keepChanges } = await import('../frontend/own/drafts.js');
const { find, setOwn } = await import('../effects/engine/catalogue/catalogue.js');
const { NEW } = await import('../effects/engine/catalogue/recipes.js');

test('a recipe that is being written is one step by its name, a show by its id', () => {
  const recipe = (name, strength) => ({
    id: NEW,
    params: { recipe: { id: NEW, name, layers: [{ block: 'background', strength }] } },
  });
  assert.equal(stepOf(recipe('Lake', 0.5)).key, stepOf(recipe('Lake', 0.9)).key);
  assert.notEqual(stepOf(recipe('Lake', 0.5)).key, stepOf(recipe('Fire', 0.5)).key);
  assert.deepEqual(stepOf({ id: 'candles', params: { count: 9 } }), {
    key: 'candles',
    id: 'candles',
    params: { count: 9 },
    mine: false,
  });
});

test('what was tuned and then saved is the same picture, and another one is not', () => {
  const { effect } = find('candles');
  const tuned = stepOf({ id: 'candles', params: { count: 9 } });
  setOwn({
    profiles: [
      { id: 'p-1', name: 'Nine', effect: 'candles', params: { count: 9 } },
      { id: 'p-2', name: 'Ten', effect: 'candles', params: { count: 10 } },
    ],
  });
  const show = id => ({ id, effect, base: find(id).params, params: {} });
  assert.ok(isSaved(tuned, show('p-1')));
  assert.ok(!isSaved(tuned, show('p-2')));
  assert.ok(!isSaved(tuned, show('candles')));
  assert.equal(isSaved(tuned, { id: 'aurora', effect: find('aurora').effect, base: {}, params: {} }), false);
  setOwn({});
  assert.equal(isSaved(stepOf({ id: 'p-1', params: {} }), show('candles')), false, 'one that is gone');
});

// ------------------------------------------------------------- the two buttons
await need('playing');
/** A page around the buttons: what plays on its screen is `page.on`. `programs` says what becomes of each when it
 * runs. */
function pressed(t, programs = {}) {
  t.mock.method(globalThis, 'setInterval', () => 0);
  const parts = {};
  const tokens = { sessionStorage: { getItem: () => null, setItem() {} }, addEventListener() {} };
  for (const [name, value] of Object.entries(tokens)) globalThis[name] ??= value;
  for (const id of ['back', 'next', 'turning', 'turnsGroup', 'turnsLeft', 'turnsOff'])
    parts[id] = Object.assign(element('button'), { contains: () => false });
  document.getElementById = id => parts[id];
  const show = (id, params) => ({ id, effect: find(id).effect, base: {}, params });
  const page = {
    here: { id: null },
    guest: null,
    told: [],
    said: [],
    state: { flashing: true, rotate: false, groups: [], show: {} },
    cards: ['storm', 'snow'],
    get on() {
      return page.guest ? page.guest.name?.() : page.here.id;
    },
    choose(id, params = {}) {
      page.guest = null;
      page.here = show(id, params);
      page.told.push([id, params]);
      playing.note();
      playing.draw();
    },
    run(name) {
      const played = { work: name, name, text: name };
      page.guest = { name: () => name, step: () => played };
      playing.note();
      playing.draw();
    },
    async press(id) {
      parts[id].onclick();
      await pause(5);
    },
    says: id => parts[id].title,
  };
  const playing = openPlaybackButtons(
    {
      here: () => page.here,
      guest: () => page.guest,
      aside: () => null,
      state: () => page.state,
      inStep: () => true,
      wake() {},
      view: { play() {} },
      layout: async () => null,
      choosing: () => () => true,
      say: key => page.said.push(key),
      cards: () => page.cards,
      async attempt(id, params) {
        page.choose(id, params);
        return true;
      },
      async choose(id) {
        page.choose(id);
      },
      borrow(guest) {
        page.guest = guest;
        playing.note();
      },
      leaveGuest() {
        page.guest = null;
      },
      ended() {
        page.guest = null;
        playing.returned();
      },
      next: () => page.told.push('next'),
    },
    async ({ work }) => (programs[work] ? { problem: programs[work] } : { effect: {}, close() {} }),
  );
  return { page, playing };
}

test('the colours somebody chose last are not lost on the way back', async t => {
  const { page } = pressed(t);
  const red = { count: 9 };
  const blue = { count: 20 };
  const tuned = params => {
    keepChanges('candles', params);
    page.choose('candles', params);
  };
  tuned(red);
  page.choose('aurora');
  tuned(blue);
  page.choose('snow');
  for (let i = 0; i < 3; i++) await page.press('back');
  assert.equal(page.here.id, 'candles');
  assert.equal(page.here.params, blue);
  // Those of a link or another phone are not kept here: they come back as they were.
  page.choose('candles', { count: 5 });
  page.choose('snow');
  await page.press('back');
  assert.deepEqual(page.here.params, { count: 5 });
  keepChanges('candles', {});
});

test('a program that does not run after all: one stays, and nothing else goes on the tree', async t => {
  const { page } = pressed(t, { Second: 'broken' });
  page.choose('candles');
  page.run('Second');
  await page.press('back');
  assert.equal(page.says('next'), text('playing.next_is', { name: 'Second' }));
  page.told.length = 0;
  await page.press('next');
  assert.equal(page.on, 'candles');
  assert.deepEqual(page.told, []);
  assert.deepEqual(page.said, ['playing.failed']);
  // Now that it is known the button says something else, and that is what one gets.
  assert.notEqual(page.says('next'), text('playing.next_is', { name: 'Second' }));
  await page.press('next');
  assert.equal(page.on, 'storm');
});

test('while the editor shows nothing of its own, back leads to what was on last', async t => {
  const { page, playing } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  page.guest = { name: () => 'not started' };
  playing.note();
  playing.draw();
  await page.press('back');
  assert.equal(page.on, 'snow');
  await page.press('back');
  assert.equal(page.on, 'aurora');
});

test('nothing may flash from now on: a program that plays by itself is tried again, and ended', async t => {
  const programs = {};
  const { page, playing } = pressed(t, programs);
  page.choose('snow');
  page.run('Party');
  await page.press('back');
  await page.press('next');
  assert.ok(page.guest.passing);
  assert.equal(page.on, 'Party');
  await playing.again(0);
  assert.equal(page.on, 'Party', 'a harmless one goes on');
  programs.Party = 'flashing';
  await playing.again(0);
  assert.equal(page.on, 'snow');
  assert.equal(page.said.at(-1), 'ui.no_flashing');
});

test('what is on the real tree for a moment is no step: nobody chose it', async t => {
  const { page, playing } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  /** The page follows the tree. */
  const follow = (id, moment) => {
    page.state = { ...page.state, show: { id }, moment };
    page.here = { ...page.here, id, effect: find(id).effect, params: {} };
    playing.note();
    playing.draw();
  };
  follow('disco', { left_s: 20, covers: true });
  assert.equal(page.says('back'), text('playing.back_to', { name: titleOf('snow') }), 'to what is below it');
  follow('snow', null);
  assert.equal(page.says('back'), text('playing.back_to', { name: titleOf('aurora') }), 'the party is forgotten');
  follow('storm', { left_s: 20, covers: false });
  assert.equal(page.says('back'), text('playing.back_to', { name: titleOf('snow') }), 'under another brightness it counts');
  follow('disco', { left_s: 20, covers: true });
  // Somebody tunes the party: then it is their choice.
  playing.note({ isFollowing: false });
  follow('snow', null);
  assert.equal(page.says('back'), text('playing.back_to', { name: titleOf('disco') }));
});

test('a group without another one: no time left, and the next card instead', async t => {
  const { page, playing } = pressed(t);
  page.choose('snow');
  page.state = {
    flashing: true,
    rotate: true,
    next_s: null,
    group: 'g',
    groups: [{ id: 'g', name: 'G', shows: ['snow'] }],
    show: { id: 'snow' },
  };
  playing.draw();
  page.told.length = 0;
  await page.press('next');
  assert.equal(page.on, 'storm');
  page.state = { ...page.state, next_s: 90 };
  playing.draw();
  assert.equal(page.says('next'), text('playing.next_turn'));
  await page.press('next');
  assert.equal(page.told.at(-1), 'next');
});
