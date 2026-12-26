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

test('what covered the screen is over: a step back, and forward leads to it again', () => {
  const past = walked('candles', 'show');
  past.uncovered(step('candles'));
  assert.deepEqual([past.length, past.at, past.now.key], [2, 0, 'candles']);
  // Something else has begun under it.
  const under = walked('candles', 'show');
  under.uncovered(step('sea'));
  assert.equal(back(under), 'candles');
  assert.deepEqual([ahead(under), ahead(under)], ['sea', 'show']);
  // One had gone back to it from there.
  const from = walked('candles', 'show', 'sea', 'snow');
  from.go(1);
  from.uncovered(step('sea'));
  assert.deepEqual([from.length, from.at, ahead(from), ahead(from)], [4, 1, 'show', 'snow']);
  const full = walked(...Array.from({ length: 50 }, (_, i) => `s${i}`));
  full.uncovered(step('sea'));
  assert.deepEqual([full.length, full.now.key, ahead(full)], [50, 'sea', 's49']);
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
const { need, t: text, use } = await import('../frontend/ui/i18n.js');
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
/** What the tree says of a light show that lies over what is on. */
const evening = (more = {}) => ({ id: 'evening', name: { en: 'Evening', hu: 'Este' }, phase: 'playing', seconds: 60, at_s: 0, ...more });
/** A page around the buttons: what plays on its screen is `page.on`. `programs` says what becomes of each when it
 * runs, and `kept` is the past from before the page was loaded. */
function pressed(t, programs = {}, kept = null) {
  t.mock.method(globalThis, 'setInterval', () => 0);
  const parts = {};
  const tokens = { sessionStorage: { getItem: () => null, setItem() {} }, addEventListener() {} };
  for (const [name, value] of Object.entries(tokens)) globalThis[name] ??= value;
  t.mock.method(globalThis.sessionStorage, 'getItem', () => JSON.stringify(kept));
  for (const id of ['back', 'next', 'turning', 'turnsGroup', 'turnsLeft', 'turnsOff'])
    parts[id] = Object.assign(element('button'), { contains: () => false });
  document.getElementById = id => parts[id];
  const show = (id, params) => ({ id, effect: find(id).effect, base: {}, params });
  const page = {
    here: { id: null },
    guest: null,
    isInStep: true,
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
      playing.note({ isFollowing: false });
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
    /** How long until the next one of the group, as the line says it. */
    line: () => parts.turnsLeft.textContent,
    /** The tree says how it is: what plays, or lies over it, may have been chosen elsewhere. */
    hear(news) {
      page.state = { ...page.state, ...news };
      const { id } = page.state.show;
      if (id !== null && id !== page.here.id) {
        page.here = show(id, {});
        playing.note();
      }
      playing.follow();
      playing.draw();
    },
    /** Resolves when the server has the light show where it is wanted, or not. */
    still: async () => {},
    /** Whether the tree says at once that it is there. */
    stillTells: true,
  };
  const playing = openPlaybackButtons(
    {
      here: () => page.here,
      guest: () => page.guest,
      aside: () => null,
      state: () => page.state,
      inStep: () => page.isInStep,
      hasLightShows: () => true,
      async still(id, at_s) {
        page.told.push(['still', id, at_s]);
        await page.still(id);
        if (page.stillTells) page.hear({ light_show: evening({ id, phase: 'paused', at_s }) });
      },
      wake() {},
      view: { play() {} },
      layout: async () => null,
      choosing: () => () => true,
      say: key => page.said.push(key),
      cards: () => page.cards,
      async attempt(id, params) {
        page.state = { ...page.state, light_show: null };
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

// ------------------------------------------------------------------ light shows
/** Whether the clock says so. `clock.now` can be moved on. */
function pretendClock(t) {
  const clock = { now: 1e12 };
  t.mock.method(Date, 'now', () => clock.now);
  return clock;
}
const backTo = name => text('playing.back_to', { name });
const nextIs = name => text('playing.next_is', { name });

test('a light show is one step, and back leads to what was on before it', async t => {
  const { page } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening({ phase: 'making' }) });
  assert.equal(page.says('back'), backTo(titleOf('aurora')), 'it is only being made');
  page.hear({ light_show: evening() });
  assert.equal(page.says('back'), backTo(titleOf('snow')));
  // Somebody seeks in it, lets it stand still, and goes on.
  for (const more of [{ at_s: 40 }, { phase: 'paused', at_s: 41 }, { at_s: 5 }]) page.hear({ light_show: evening(more) });
  await page.press('back');
  assert.equal(page.on, 'snow');
  assert.equal(page.told.at(-1)[0], 'snow', 'that ends the show');
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
  assert.equal(page.says('next'), nextIs('Evening'));
});

test('what goes on unseen under a light show is no step', async t => {
  const { page } = pressed(t);
  page.choose('aurora');
  page.hear({ show: { id: 'aurora' }, light_show: evening() });
  for (const id of ['snow', 'storm', 'sea']) page.hear({ show: { id } });
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
  // It is over, and what has begun meanwhile is seen: forward leads to the show all the same.
  page.hear({ light_show: null });
  assert.equal(page.says('next'), nextIs('Evening'));
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
});

test('a light show that has ended by itself is a step back, and forward it begins anew', async t => {
  const clock = pretendClock(t);
  const { page } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening({ at_s: 58 }) });
  clock.now += 2500;
  page.hear({ light_show: null });
  assert.equal(page.on, 'snow');
  assert.equal(page.says('next'), nextIs('Evening'));
  await page.press('next');
  assert.deepEqual(page.told.at(-1), ['still', 'evening', 0]);
  assert.equal(page.says('back'), backTo(titleOf('snow')));
});

test('one that was left before its end stands still there when one comes back to it', async t => {
  const clock = pretendClock(t);
  const { page } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening({ at_s: 20 }) });
  clock.now += 1000;
  page.hear({}); // the page is drawn anew, and the tree has said nothing new
  clock.now += 1000;
  await page.press('back');
  await page.press('next');
  assert.deepEqual(page.told.at(-1), ['still', 'evening', 22]);
  // Forgotten for ten minutes: then it is over where it stood.
  clock.now += 600000;
  page.hear({ light_show: null });
  await page.press('next');
  assert.deepEqual(page.told.at(-1), ['still', 'evening', 22]);
});

test('one light show after the other: each is a step', async t => {
  const { page } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  page.hear({ light_show: evening({ id: 'morning', name: { en: 'Morning' } }) });
  assert.equal(page.says('back'), backTo('Evening'));
  page.hear({ light_show: null });
  assert.equal(page.says('next'), nextIs('Morning'));
  assert.equal(page.says('back'), backTo('Evening'));
});

test('what is chosen on another device while a light show is on comes after it', async t => {
  const { page } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  page.hear({ show: { id: 'sea' }, light_show: null });
  assert.equal(page.says('back'), backTo('Evening'));
  // Chosen here: the tree may say once more what it did before.
  page.hear({ light_show: evening() });
  page.choose('aurora');
  page.hear({ show: { id: 'aurora' } });
  page.hear({ light_show: null });
  assert.equal(page.says('back'), backTo('Evening'));
  await page.press('back');
  assert.equal(page.told.at(-1)[0], 'still');
  assert.equal(page.says('next'), nextIs(titleOf('aurora')));
});

test('a light show that cannot be played is left out after one try, and the buttons go on', async t => {
  for (const [error, said] of [
    [{ refused: true, reason: 'unknown light show' }, 'ui.tree_refused'],
    [{ refused: true, reason: 'flashing' }, 'ui.no_flashing'],
  ]) {
    const { page } = pressed(t);
    page.choose('aurora');
    page.hear({ show: { id: 'aurora' }, light_show: evening() });
    page.hear({ light_show: null });
    page.choose('snow');
    page.hear({ show: { id: 'snow' } });
    page.choose('aurora');
    page.hear({ show: { id: 'aurora' }, light_show: evening({ id: 'gone', name: { en: 'Gone' } }) });
    page.hear({ show: { id: 'sea' }, light_show: null });
    page.still = async () => {
      throw Object.assign(new Error('no'), error);
    };
    await page.press('back');
    assert.equal(page.on, 'sea');
    assert.deepEqual(page.said, [said]);
    assert.equal(page.says('back'), backTo(titleOf('aurora')));
    await page.press('back');
    assert.equal(page.on, 'aurora');
    t.mock.restoreAll();
  }
});

test('while the pictures of a light show are being made the buttons go on working', async t => {
  const { page } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  page.hear({ show: { id: 'sea' }, light_show: null });
  let giveUp = null;
  page.still = () => new Promise((_, failed) => {
    giveUp = () => failed(Object.assign(new Error('no'), { refused: true, reason: 'changed meanwhile' }));
  });
  await page.press('back');
  page.hear({ light_show: evening({ phase: 'making' }) });
  assert.equal(page.says('next'), nextIs(titleOf('sea')), 'nothing has happened to the steps');
  await page.press('back');
  assert.equal(page.on, 'snow');
  giveUp();
  await pause(5);
  assert.deepEqual(page.said, []);
  assert.equal(page.says('next'), nextIs('Evening'));
});

test('the tree says a little later that the light show is there again, and once more when its song is loaded', async t => {
  const clock = pretendClock(t);
  const { page } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  const over = { show: { id: 'snow' }, light_show: null };
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  page.hear(over);
  page.stillTells = false;
  await page.press('next');
  page.hear(over); // asked before that
  assert.equal(page.says('back'), backTo(titleOf('snow')));
  for (const phase of ['paused', 'loading', 'playing']) {
    page.hear({ light_show: evening({ phase }) });
    assert.equal(page.says('back'), backTo(titleOf('snow')), phase);
  }
  page.hear(over);
  assert.equal(page.says('next'), nextIs('Evening'));
  // Somebody has ended it before the tree could say anything of it.
  await page.press('next');
  clock.now += 6000;
  page.hear(over);
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
});

test('something for a moment over a light show, or one that ends below it', async t => {
  const { page } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  const party = { show: { id: 'disco' }, moment: { left_s: 20, covers: true } };
  page.hear(party);
  assert.equal(page.says('back'), backTo('Evening'), 'to what is below it');
  page.hear({ show: { id: 'snow' }, moment: null });
  assert.equal(page.says('back'), backTo(titleOf('snow')), 'the party is forgotten');
  page.hear(party);
  page.hear({ light_show: null });
  page.hear({ show: { id: 'snow' }, moment: null });
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
  assert.equal(page.says('next'), nextIs('Evening'));
});

test('where the buttons follow nothing a light show is no step, and none leads to one', async t => {
  const { page } = pressed(t);
  page.choose('aurora');
  page.choose('snow');
  page.isInStep = false;
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
  page.isInStep = true;
  page.hear({});
  assert.equal(page.says('back'), backTo(titleOf('snow')));
  page.hear({ light_show: null });
  assert.equal(page.says('next'), nextIs('Evening'));
  page.isInStep = false;
  page.hear({});
  assert.equal(page.says('next'), nextIs(titleOf('storm')));
});

test('a group that takes turns waits under a light show, and does not hide the way to it', async t => {
  const { page } = pressed(t);
  page.choose('snow');
  const groups = [{ id: 'g', name: 'G', shows: ['snow', 'sea'] }];
  page.hear({ show: { id: 'snow' }, rotate: true, next_s: 90, group: 'g', groups });
  assert.equal(page.says('next'), text('playing.next_turn'));
  assert.notEqual(page.line(), '');
  page.hear({ light_show: evening() });
  assert.equal(page.says('next'), nextIs(titleOf('storm')));
  assert.equal(page.line(), '', 'it does not count down');
  page.hear({ light_show: null });
  assert.notEqual(page.line(), '');
  assert.equal(page.says('next'), nextIs('Evening'));
});

test('an open program and a light show: each is gone back to', async t => {
  const { page, playing } = pressed(t);
  page.choose('snow');
  page.run('Mine');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  assert.equal(page.says('back'), backTo(titleOf('snow')), 'the program has the screen');
  page.guest = null;
  playing.returned();
  playing.draw();
  assert.equal(page.says('back'), backTo('Mine'));
  await page.press('back');
  assert.equal(page.on, 'Mine');
  await page.press('next');
  assert.deepEqual([page.guest, page.told.at(-1)[0]], [null, 'still']);
  assert.equal(page.says('back'), backTo('Mine'));
});

test('the steps from before light shows were steps go on working, and a light show is one after a reload', async t => {
  const steps = [
    { key: 'aurora', id: 'aurora', params: {}, mine: true },
    { key: 'code 1', work: '1', name: 'Mine', text: 'x', stored: false },
    { key: 'snow', id: 'snow', params: {}, mine: true },
  ];
  const { page, playing } = pressed(t, {}, { list: steps, at: 2 });
  page.choose('snow');
  assert.equal(page.says('back'), backTo('Mine'));
  await page.press('back');
  await page.press('back');
  assert.equal(page.on, 'aurora');
  t.mock.restoreAll();
  assert.ok(playing);

  // It was on when the page was loaded again: over by now, or still there.
  const light = { key: 'light show evening', lightShow: 'evening', name: { en: 'Evening' }, seconds: 60, at_s: 9, told_ms: null };
  const kept = { list: [steps[0], light], at: 1 };
  const over = pressed(t, {}, kept).page;
  over.hear({ show: { id: 'aurora' } });
  assert.equal(over.says('next'), nextIs('Evening'));
  t.mock.restoreAll();
  const on = pressed(t, {}, kept).page;
  on.hear({ show: { id: 'aurora' }, light_show: evening() });
  assert.equal(on.says('back'), backTo(titleOf('aurora')));
  await on.press('back');
  assert.equal(on.says('next'), nextIs('Evening'));
});

test('the buttons say its name in the language of the page', async t => {
  const { page, playing } = pressed(t);
  page.choose('snow');
  page.hear({ show: { id: 'snow' }, light_show: evening() });
  page.hear({ light_show: null });
  assert.ok(page.says('next').includes('Evening'));
  await use('hu');
  t.after(() => use('en'));
  playing.draw();
  assert.ok(page.says('next').includes('Este'), page.says('next'));
});

test('a page that is opened while a light show is on knows what is below it', async t => {
  const { page } = pressed(t);
  page.hear({ show: { id: 'aurora' }, light_show: evening() });
  assert.equal(page.says('back'), backTo(titleOf('aurora')));
});
