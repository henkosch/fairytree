/* Effects from the lab that nobody has saved yet. This browser keeps the last
 * few, so none is lost when something else is played, a link is opened, or the
 * page is closed.
 */
import { checkRecipe, compactRecipe } from '../effects/lib/recipe.js';
import { memory } from './storage.js';

const MOST = 6;
export const newDraft = () => Math.random().toString(36).slice(2, 10);
/** Keeps a recipe under a key of newDraft(), the latest first. */
export function keepDraft(key, recipe) { memory.set({ drafts: [{ key, recipe: compactRecipe(recipe) }, ...memory.get('drafts').filter(d => d.key !== key)].slice(0, MOST) }); }
export function dropDraft(key) { memory.set({ drafts: memory.get('drafts').filter(d => d.key !== key) }); }
/** Those that can be gone on with: [{ key, recipe }]. */
export const drafts = () => memory.get('drafts').map(({ key, recipe }) => ({ key, recipe: checkRecipe(recipe).recipe })).filter(d => d.recipe);
