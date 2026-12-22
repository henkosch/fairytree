/* Recipes as shows: the ready ones, and those somebody made in the effect lab.
 *
 * An own recipe is played by one effect, NEW, whose only parameter is the
 * recipe; so a player needs to know nothing about whose recipes there are, and
 * the lab can play what is not saved yet. The rules for changing the own ones
 * are the same on the server and in the browser of the online demo.
 */
import { fromRecipe } from '../effects/lib/layers.js';
import { MOODS, checkRecipe, compactRecipe } from '../effects/lib/recipe.js';
import { RECIPES } from '../effects/recipes/index.js';

/** The id under which a recipe plays that has none of its own yet. */
export const NEW = 'r-new';
const READY = RECIPES.map(fromRecipe);
const STARTER = { id: NEW, name: 'New', layers: [{ block: 'background', strength: 0.6 }] };
const NEWS = new Map([undefined, ...MOODS].map(mood => [mood, fromRecipe({ ...STARTER, ...(mood && { mood }) })]));

const checked = new WeakMap();           // the kept form of an own recipe -> what checkRecipe made of it
function good(kept) {
  const { flashes, ...recipe } = kept;                 // what was measured is no part of the recipe
  if (!checked.has(kept)) checked.set(kept, checkRecipe(recipe).recipe);
  return checked.get(kept);
}
/** What a recipe's id stands for (web/app/catalogue.js), or null. The ready ones come first: nobody can take their place. */
export function findRecipe(id, own) {
  const ready = READY.find(e => e.id === id);
  if (ready) return { id, effect: ready, params: {}, flashes: false };
  if (id === NEW) return { id, effect: NEWS.get(undefined), params: {}, flashes: false };
  const kept = own.find(r => r.id === id), recipe = kept && good(kept);
  return recipe ? { id, effect: NEWS.get(recipe.mood), params: { recipe }, name: recipe.name, flashes: !!kept.flashes } : null;
}
export const READY_RECIPES = READY.map(e => e.id);

const MOST = 200;
/** The own recipes. `save()` is called after every change. */
export function openRecipes(list, save) {
  return {
    list: () => list,
    /** A new one, or changes to one. Returns its id, or null if it is not a good recipe. */
    save({ id, flashes, ...recipe }) {
      const old = list.findIndex(r => r.id === id);
      if (old < 0) { if (list.length >= MOST) return null; id = 'r-' + Math.random().toString(36).slice(2, 10).padEnd(8, '0'); }
      const { recipe: clean } = checkRecipe({ ...recipe, id });
      if (!clean) return null;
      const kept = compactRecipe(clean);
      list = old < 0 ? [...list, kept] : list.map((r, k) => (k === old ? kept : r));
      save();
      return id;
    },
    /** What measuring one showed, unless it was changed in the meantime. */
    measured(kept, flashes) {
      if (!list.includes(kept)) return;
      list = list.map(r => (r === kept ? { ...r, flashes } : r));
      save();
    },
    remove(id) {
      if (!list.some(r => r.id === id)) return false;
      list = list.filter(r => r.id !== id);
      save();
      return true;
    },
  };
}

/** A recipe as one word for an address, and back: null if it is no good. */
export function packRecipe(recipe) {
  const { id, ...rest } = compactRecipe(recipe);
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(rest)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const LONGEST = 6000;
export function unpackRecipe(word) {
  if (word.length > LONGEST) return null;
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(word.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
    return checkRecipe({ ...JSON.parse(text), id: NEW }).recipe;
  } catch (e) { return null; }
}
