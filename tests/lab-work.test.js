/* Working in the effect lab (web/app/panels/lab/work.js, keeping.js): what plays,
 * and what is said when it is something else. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fakePage } from './help/fake-page.js';

fakePage();
const { find, setOwn } = await import('../web/shared/catalogue.js');
const { openKeeping } = await import('../web/app/panels/lab/keeping.js');
const { openLabWork, recipeOf } = await import('../web/app/panels/lab/work.js');

const recipeWith = strength => ({ id: 'r-1', name: 'Party', layers: [{ block: 'background', strength }] });
const showOf = (id, params = {}) => ({ id, effect: find(id).effect, base: find(id).params, params });

/** The lab with the saved recipe r-1, on a tree that shows it as it was saved. */
function openLab(t) {
  setOwn({ recipes: [recipeWith(0.2)] });
  t.after(() => setOwn({}));
  let playing = showOf('r-1');
  const show = { now: () => playing, change() {}, become() {}, play: async () => true };
  const connection = {
    async saveRecipe(recipe) {
      setOwn({ recipes: [recipe] });
      return recipe.id;
    },
  };
  const page = { show, own: {} };
  const work = openLabWork({ page, tell() {} });
  const keeping = openKeeping({ connection, page, work, panel: { say() {}, draw() {}, isOpen: () => true } });
  work.adopt(playing);
  return {
    work,
    keeping,
    /** Something else is on the tree now. */
    playOther() {
      playing = showOf('candles');
      work.compare(playing);
    },
  };
}
const saved = () => new Promise(done => setTimeout(done, 5));

test('an effect that was refused for flashing is still called that after it was saved', async t => {
  const { work, keeping } = openLab(t);
  const wanted = { ...work.now.recipe, layers: [{ ...work.now.recipe.layers[0], strength: 0.9 }] };
  work.edit(wanted);
  work.compare(showOf('r-1'), 'flashing');
  assert.equal(work.absence, 'refused');
  keeping.save();
  await saved();
  assert.equal(recipeOf(showOf('r-1')).layers[0].strength, 0.9, 'it is saved');
  assert.equal(work.absence, 'refused');
});

test('after saving it is still known that something else has begun', async t => {
  const { work, keeping, playOther } = openLab(t);
  playOther();
  keeping.save();
  await saved();
  assert.equal(work.absence, 'away');
});
