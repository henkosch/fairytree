/* What nobody has saved yet: effects from the lab, and changes to a show. This
 * browser keeps them, so none is lost when something else is played, a link is
 * opened, or the page is closed.
 */
import { checkRecipe, compactRecipe } from '../../effects/engine/recipes/recipe.js';
import { find, shows } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { freeName } from '../ui/names.js';
import { memory } from '../data/storage.js';

const MOST = 40;
export const newDraft = () => Math.random().toString(36).slice(2, 10);
/** Notes that an effect of one's own was worked on just now; `id` is a draft's key, or a show's. */
export const touch = id => memory.set(now(id));
const now = id => ({ worked: { ...memory.get('worked'), [id]: Date.now() } });
/** For one that is no longer there. */
export const forget = id => {
  const { [id]: gone, ...worked } = memory.get('worked');
  if (gone) memory.set({ worked });
};
/** Keeps a recipe under a key of newDraft(), the latest first. Says whether this browser had room for it. */
export function keepDraft(key, recipe) {
  return memory.set({
    ...now(key),
    drafts: [{ key, recipe: compactRecipe(recipe) }, ...memory.get('drafts').filter(d => d.key !== key)].slice(0, MOST),
  });
}
export function dropDraft(key) {
  forget(key);
  memory.set({ drafts: memory.get('drafts').filter(d => d.key !== key) });
}
/** Those that can be gone on with: [{ key, recipe }]. */
export function drafts() {
  rescue();
  return memory
    .get('drafts')
    .map(({ key, recipe }) => ({ key, recipe: checkRecipe(recipe).recipe }))
    .filter(d => d.recipe);
}

/** Every recipe of one's own, saved or not, the one worked on last before the others:
 * [{ id, key, name, recipe, unsaved }]. `id` is the show it is, `key` that of a
 * draft. `unsaved` is 'new' for a draft and 'changed' for one with changes. */
export function ownWork() {
  const list = drafts().map(({ key, recipe }) => ({ id: NEW, key, name: recipe.name, recipe, unsaved: 'new' }));
  for (const show of shows())
    if (show.name && show.effect.defaults.recipe) {
      const changed = checkRecipe(changesTo(show.id)?.recipe ?? null).recipe;
      const recipe = changed ?? show.params.recipe;
      list.push({ id: show.id, key: null, name: recipe.name, recipe, unsaved: changed ? 'changed' : '' });
    }
  return lastFirst(list);
}
/** The one worked on last before the others; those nobody has touched here stay in their order. */
export function lastFirst(list) {
  const worked = memory.get('worked');
  const when = one => Number(worked[one.key ?? one.id]) || 0;
  return list.sort((a, b) => when(b) - when(a));
}

// Changes belong to the show as it was saved then: { of, params }. When somebody
// saves it anew or removes it, they must not come back by themselves.
const savedAs = id => {
  const show = find(id);
  let sum = 0;
  if (show?.name) for (const c of JSON.stringify(show.params)) sum = (31 * sum + c.codePointAt(0)) | 0;
  return sum;
};
const fitting = (id, kept) => !!find(id) && (kept?.of ?? 0) === savedAs(id);

/** Keeps the changes to a show; none at all are forgotten. A new recipe is a draft, not a change. */
export function keepChanges(id, params) {
  const { [id]: was, ...tuned } = memory.get('tuned');
  if (Object.keys(params).length && find(id)?.name) touch(id);
  memory.set({
    tuned: Object.keys(params).length && id !== NEW ? { ...tuned, [id]: { of: savedAs(id), params } } : tuned,
  });
}
/** The changes this browser last made to a show, or nothing. */
export function changesTo(id) {
  const kept = memory.get('tuned')[id];
  return kept && fitting(id, kept) ? kept.params : undefined;
}
/** Those to a version that is no longer the saved one: to be offered, not played. */
export function oldChangesTo(id) {
  const kept = memory.get('tuned')[id];
  return kept?.params && find(id) && !fitting(id, kept) ? kept.params : undefined;
}

/** A changed recipe becomes a draft of its own when its show was saved anew or removed, or is one of ours. */
function rescue() {
  for (const [id, kept] of Object.entries(memory.get('tuned'))) {
    const { recipe } = checkRecipe(kept?.params?.recipe ?? null);
    // Ours stay as they are: what somebody made of one is an effect of their own.
    if (fitting(id, kept) && (find(id).name || !recipe)) continue;
    const same = r => JSON.stringify({ ...r, id: NEW });
    const names = [...shows().map(show => show.name), ...memory.get('drafts').map(d => d.recipe?.name)];
    // Two of the same name would be hard to tell apart, and one that was saved meanwhile is not needed twice.
    if (recipe && same(recipe) !== same(find(id)?.params.recipe))
      keepDraft(newDraft(), { ...recipe, id: NEW, name: freeName(recipe.name, names) });
    if (recipe || !find(id)) keepChanges(id, {});
  }
}
