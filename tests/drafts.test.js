/* What the lab and the page keep for somebody who has not saved it, and what the demo makes of a saved recipe. */
import assert from 'node:assert/strict';
import test from 'node:test';

const stored = new Map();
globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v) };
const { dropDraft, drafts, keepDraft, newDraft } = await import('../web/app/drafts.js');
const { memory } = await import('../web/app/storage.js');
const { inBrowser } = await import('../web/app/in-browser.js');
const { NEW } = await import('../web/app/recipes.js');
const { fromLink } = await import('../web/app/settings.js');
const { checkRecipe } = await import('../web/effects/lib/recipe.js');

const recipe = (name, ...blocks) => checkRecipe({ id: NEW, name, layers: blocks.map(block => ({ block })) }).recipe;

test('unsaved effects are kept, the latest first, each under its own key', () => {
  const [lake, fire] = [newDraft(), newDraft()];
  keepDraft(lake, recipe('Lake', 'rings')); keepDraft(fire, recipe('Fire', 'fire')); keepDraft(lake, recipe('Lake', 'rings', 'snow'));
  assert.deepEqual(drafts().map(d => [d.recipe.name, d.recipe.layers.length]), [['Lake', 2], ['Fire', 1]]);
  assert.deepEqual(drafts()[0], { key: lake, recipe: recipe('Lake', 'rings', 'snow') }, 'as it was, to be gone on with');
  dropDraft(lake);
  assert.deepEqual(drafts().map(d => d.key), [fire]);
  for (let k = 0; k < 20; k++) keepDraft(newDraft(), recipe('Many ' + k, 'snow'));
  assert.deepEqual([drafts().length, drafts()[0].recipe.name], [6, 'Many 19']);
  memory.set({ drafts: [{ key: 'x', recipe: { name: 'Damaged' } }, ...memory.get('drafts')] });
  assert.ok(drafts().every(d => d.key !== 'x'));
});

test('in the demo a recipe that is saved goes on under its new id, but not in place of something else', async () => {
  const demo = inBrowser(); let state;
  demo.watch(s => { state = s; });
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
