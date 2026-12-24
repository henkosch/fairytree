/* What the lab and the page keep for somebody who has not saved it, and what the demo makes of a saved recipe. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { storageIn } from './help/fake-page.js';

const stored = new Map();
globalThis.localStorage = storageIn(stored);
const { changesTo, dropDraft, drafts, keepChanges, keepDraft, newDraft, oldChangesTo, ownWork, touch } =
  await import('../frontend/own/drafts.js');
const { memory, remembered } = await import('../frontend/data/storage.js');
const { setOwn } = await import('../effects/engine/catalogue/catalogue.js');
const { inBrowser } = await import('../frontend/data/in-browser.js');
const { NEW } = await import('../effects/engine/catalogue/recipes.js');
const { freeName } = await import('../frontend/ui/names.js');
const { fromLink } = await import('../effects/engine/catalogue/settings.js');
const { checkRecipe } = await import('../effects/engine/recipes/recipe.js');

const recipe = (name, ...blocks) => checkRecipe({ id: NEW, name, layers: blocks.map(block => ({ block })) }).recipe;

test('unsaved effects are kept, the latest first, each under its own key', () => {
  const [lake, fire] = [newDraft(), newDraft()];
  keepDraft(lake, recipe('Lake', 'rings'));
  keepDraft(fire, recipe('Fire', 'fire'));
  keepDraft(lake, recipe('Lake', 'rings', 'snow'));
  assert.deepEqual(
    drafts().map(d => [d.recipe.name, d.recipe.layers.length]),
    [
      ['Lake', 2],
      ['Fire', 1],
    ],
  );
  assert.deepEqual(
    drafts()[0],
    { key: lake, recipe: recipe('Lake', 'rings', 'snow') },
    'as it was, to be gone on with',
  );
  dropDraft(lake);
  assert.deepEqual(
    drafts().map(d => d.key),
    [fire],
  );
  for (let k = 0; k < 50; k++) keepDraft(newDraft(), recipe('Many ' + k, 'snow'));
  assert.equal(drafts().length, 40);
  assert.equal(drafts()[0].recipe.name, 'Many 49');
  memory.set({ drafts: [{ key: 'x', recipe: { name: 'Damaged' } }, ...memory.get('drafts')] });
  assert.ok(drafts().every(d => d.key !== 'x'));
});

test("the list of one's own has the saved and the unsaved, the one worked on last first", t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  memory.set({ drafts: [], tuned: {}, worked: {} });
  const saved = name => ({ id: 'r-' + name.toLowerCase(), name, layers: [{ block: 'rings' }] });
  setOwn({
    recipes: [saved('Old'), saved('Newer')],
    profiles: [{ id: 'p-1', name: 'Tuned', effect: 'candles', params: {} }],
  });
  const list = () => ownWork().map(({ name, unsaved }) => [name, unsaved]);
  assert.deepEqual(
    list(),
    [
      ['Newer', ''],
      ['Old', ''],
    ],
    'without what the lab cannot open',
  );
  keepDraft(newDraft(), recipe('Lake', 'rings'));
  t.mock.timers.tick(1000);
  keepChanges('r-old', { recipe: { ...recipe('Old', 'rings', 'snow'), id: 'r-old' } });
  assert.deepEqual(list(), [
    ['Old', 'changed'],
    ['Lake', 'new'],
    ['Newer', ''],
  ]);
  assert.equal(ownWork()[0].recipe.layers.length, 2, 'with its changes');
  t.mock.timers.tick(1000);
  touch('r-newer');
  assert.equal(list()[0][0], 'Newer');
  // What an older version kept as changes to one of ours is an effect of one's own.
  keepChanges('r-hearth', { recipe: { ...recipe('By the Hearth', 'fire'), id: 'r-hearth' } });
  assert.deepEqual(list()[0], ['By the Hearth', 'new']);
  assert.equal(changesTo('r-hearth'), undefined);
  setOwn({});
  memory.set({ drafts: [], tuned: {}, worked: {} });
});

test('a copy gets a name that is free', () => {
  assert.equal(freeName('Lake', ['Fire']), 'Lake');
  assert.equal(freeName('Lake', ['Lake', 'Lake 2']), 'Lake 3');
  assert.equal(freeName('Lake 2', ['Lake 2']), 'Lake 3');
  assert.equal(freeName('Moon\u00adlight', ['Moonlight']), 'Moonlight 2');
});

test('in the demo a recipe that is saved goes on under its new id, but not in place of something else', async () => {
  const demo = inBrowser();
  let state;
  demo.watch(s => {
    state = s;
  });
  const lake = recipe('Lake', 'background', 'rings');
  await demo.show(NEW, { recipe: lake });
  const saved = await demo.saveRecipe(lake);
  assert.equal(state.show.id, saved);
  await demo.show('candles');
  await demo.saveRecipe({ ...recipe('Lake', 'background'), id: saved });
  assert.equal(state.show.id, 'candles');
});

test('the name in a link is plain text', () => {
  assert.equal(fromLink('#show=candles&name=' + encodeURIComponent('abc\u202Egnp\u0007 ')).name, 'abc gnp');
  assert.equal(fromLink('#show=candles&name=' + 'x'.repeat(500)).name.length, 60);
  assert.equal(fromLink('#show=candles&name=%E2%80%8B').name, undefined);
});

test('changes to a show come back, but not to one that was saved anew or removed', () => {
  memory.set({ drafts: [], tuned: {} });
  const mine = recipe('Lake', 'rings', 'candles');
  const lake = layers => ({
    recipes: [{ id: 'r-lake', name: 'Lake', layers }],
    profiles: [{ id: 'p-1', name: 'Mine', effect: 'candles', params: { count: 20 } }],
  });
  setOwn(lake([{ block: 'rings' }]));
  keepChanges('r-lake', { recipe: { ...mine, id: 'r-lake' } });
  keepChanges('candles', { count: 9 });
  keepChanges('p-1', { count: 5 });
  assert.equal(changesTo('r-lake').recipe.layers.length, 2);
  assert.deepEqual(drafts(), []);
  setOwn({
    recipes: lake([{ block: 'fire' }]).recipes,
    profiles: [{ id: 'p-1', name: 'Mine', effect: 'candles', params: { count: 30 } }],
  });
  assert.deepEqual([changesTo('r-lake'), changesTo('p-1'), changesTo('candles')], [undefined, undefined, { count: 9 }]);
  assert.deepEqual(oldChangesTo('p-1'), { count: 5 }, 'they can be asked for');
  assert.deepEqual(
    drafts().map(d => [d.recipe.id, d.recipe.name, d.recipe.layers.length]),
    [[NEW, 'Lake 2', 2]],
  );
  assert.equal(drafts().length, 1, 'only once');
  // What was changed here is what somebody saved meanwhile: nothing is left to keep.
  memory.set({ drafts: [] });
  setOwn(lake([{ block: 'rings' }]));
  keepChanges('r-lake', { recipe: { ...mine, id: 'r-lake' } });
  setOwn(lake([{ block: 'rings' }, { block: 'candles' }]));
  assert.deepEqual(drafts(), []);
  assert.equal(changesTo('r-lake'), undefined);
  setOwn(lake([{ block: 'rings' }]));
  memory.set({ drafts: [] });
  keepChanges('r-lake', { recipe: { ...mine, id: 'r-lake' } });
  setOwn({});
  // Removed meanwhile.
  assert.equal(drafts().length, 1);
  assert.equal(changesTo('r-lake'), undefined);
  keepChanges('candles', {});
  assert.equal(changesTo('candles'), undefined);
});

test("two tabs do not take each other's work away", () => {
  const open = () =>
    remembered(
      'tabs',
      { list: [], map: {}, deep: { groups: [], rotate: false }, one: { id: 'a' } },
      { list: 1, map: 1, deep: 4 },
    );
  open().set({
    list: [
      { id: 1, v: 'one' },
      { id: 2, v: 'two' },
    ],
    deep: { groups: [{ id: 'f', shows: ['x'] }], rotate: false },
  });
  const A = open();
  const B = open();
  A.set({
    list: [
      { id: 1, v: 'one' },
      { id: 2, v: 'two' },
      { id: 3, v: 'from A' },
    ],
    one: { id: 'A', params: {} },
  });
  B.set({
    list: [
      { id: 2, v: 'changed by B' },
      { id: 4, v: 'from B' },
    ],
    map: { b: 1 },
  });
  assert.deepEqual(
    open().get('list'),
    [
      { id: 2, v: 'changed by B' },
      { id: 4, v: 'from B' },
      { id: 3, v: 'from A' },
    ],
    'B removed the first',
  );
  // What is only for one tab stays.
  assert.deepEqual(B.get('one'), { id: 'a' });
  assert.deepEqual(open().get('one'), { id: 'A', params: {} });
  A.set({ list: [...A.get('list')], map: { a: 1 } });
  assert.deepEqual(
    A.get('list').map(x => x.id),
    [2, 4, 3],
  );
  assert.deepEqual(open().get('map'), { a: 1, b: 1 });
  A.set({ deep: { groups: [{ id: 'f', shows: ['x', 'a'] }], rotate: false } });
  B.set({
    deep: {
      groups: [
        { id: 'f', shows: ['b'] },
        { id: 'g', shows: [] },
      ],
      rotate: true,
    },
  });
  assert.deepEqual(open().get('deep'), {
    groups: [
      { id: 'f', shows: ['b', 'a'] },
      { id: 'g', shows: [] },
    ],
    rotate: true,
  });
});

test('storage that is damaged, full or cleared', async () => {
  for (const bad of ['null', '[]', '5', '{', '{"list":null,"map":[1],"flag":"x"}', '{"list":{},"map":null}']) {
    stored.set('bad', bad);
    const m = remembered('bad', { list: [], map: {}, flag: true }, { list: 1 });
    assert.deepEqual([m.get('list'), m.get('map'), m.get('flag')], [[], {}, true], bad);
  }
  stored.set('bad', '{"list":[null,{"id":1}]}');
  assert.deepEqual(remembered('bad', { list: [] }).get('list'), [{ id: 1 }]);
  const m = remembered('gone', { list: [] }, { list: 1 });
  m.set({ list: [{ id: 1 }] });
  stored.delete('gone');
  m.set({ list: [{ id: 1 }, { id: 2 }] });
  assert.deepEqual(m.get('list'), [{ id: 1 }, { id: 2 }], 'cleared by somebody: nothing of ours is lost');
  const setItem = globalThis.localStorage.setItem;
  const demo = inBrowser();
  let state;
  demo.watch(s => {
    state = s;
  });
  const before = state.recipes.length;
  globalThis.localStorage.setItem = () => {
    throw new Error('full');
  };
  try {
    assert.equal(m.set({ list: [{ id: 1 }, { id: 2 }, { id: 3 }] }), false);
    assert.equal(m.set({ list: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }] }), false);
    assert.equal(m.get('list').length, 4, 'as long as the page is open');
    await assert.rejects(demo.saveRecipe(recipe('Too much', 'snow')), { reason: 'not stored' });
    assert.equal(state.recipes.length, before);
  } finally {
    globalThis.localStorage.setItem = setItem;
  }
});

test('in two tabs of the demo, both effects are kept', async () => {
  stored.clear();
  const [A, B] = [inBrowser(), inBrowser()];
  let state;
  A.watch(() => {});
  B.watch(s => {
    state = s;
  });
  await A.saveRecipe(recipe('First', 'fire'));
  await A.favourite('candles', true);
  await B.saveRecipe(recipe('Second', 'stars'));
  await B.favourite('sea', true);
  assert.deepEqual(state.recipes.map(r => r.name).sort(), ['First', 'Second']);
  assert.deepEqual(state.favourites.toSorted(), ['candles', 'sea']);
});
