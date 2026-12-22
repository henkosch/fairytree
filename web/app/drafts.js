/* What nobody has saved yet: effects from the lab, and changes to a show. This
 * browser keeps them, so none is lost when something else is played, a link is
 * opened, or the page is closed.
 */
import { checkRecipe, compactRecipe } from '../effects/lib/recipe.js';
import { find } from './catalogue.js';
import { NEW } from './recipes.js';
import { memory } from './storage.js';

const MOST = 6;
export const newDraft = () => Math.random().toString(36).slice(2, 10);
/** Keeps a recipe under a key of newDraft(), the latest first. */
export function keepDraft(key, recipe) { memory.set({ drafts: [{ key, recipe: compactRecipe(recipe) }, ...memory.get('drafts').filter(d => d.key !== key)].slice(0, MOST) }); }
export function dropDraft(key) { memory.set({ drafts: memory.get('drafts').filter(d => d.key !== key) }); }
/** Those that can be gone on with: [{ key, recipe }]. */
export function drafts() {
  rescue();
  return memory.get('drafts').map(({ key, recipe }) => ({ key, recipe: checkRecipe(recipe).recipe })).filter(d => d.recipe);
}

// Changes belong to the show as it was saved then: { of, params }. When somebody
// saves it anew or removes it, they must not come back by themselves.
const savedAs = id => { const show = find(id); let sum = 0; if (show?.name) for (const c of JSON.stringify(show.params)) sum = (31 * sum + c.codePointAt(0)) | 0; return sum; };
const fitting = (id, kept) => !!find(id) && (kept?.of ?? 0) === savedAs(id);

/** Keeps the changes to a show; none at all are forgotten. A new recipe is a draft, not a change. */
export function keepChanges(id, params) {
  const { [id]: was, ...tuned } = memory.get('tuned');
  memory.set({ tuned: Object.keys(params).length && id !== NEW ? { ...tuned, [id]: { of: savedAs(id), params } } : tuned });
}
/** The changes this browser last made to a show, or nothing. */
export function changesTo(id) { const kept = memory.get('tuned')[id]; return kept && fitting(id, kept) ? kept.params : undefined; }
/** Those to a version that is no longer the saved one: to be offered, not played. */
export function oldChangesTo(id) { const kept = memory.get('tuned')[id]; return kept?.params && find(id) && !fitting(id, kept) ? kept.params : undefined; }

/** A changed recipe whose show was saved anew or removed becomes a draft of its own. */
function rescue() {
  for (const [id, kept] of Object.entries(memory.get('tuned'))) {
    if (fitting(id, kept)) continue;
    const { recipe } = checkRecipe(kept?.params?.recipe ?? null);
    if (recipe) keepDraft(newDraft(), { ...recipe, id: NEW });
    if (recipe || !find(id)) keepChanges(id, {});
  }
}
