/* Recipes as shows: the ready ones, and those somebody made in the effect lab.
 *
 * An own recipe is played by one effect, NEW, whose only parameter is the
 * recipe; so a player needs to know nothing about whose recipes there are, and
 * the lab can play what is not saved yet. The rules for changing the own ones
 * are the same on the server and in the browser of the online demo.
 */
import { fromRecipe } from '../recipes/layers.js';
import { MOODS, checkRecipe, compactRecipe } from '../recipes/recipe.js';
import { FLASHING, RECIPES } from '../../recipes/index.js';

/** The id under which a recipe plays that has none of its own yet. */
export const NEW = 'r-new';
/** Our recipes, as effects. */
export const READY = RECIPES.map(r => ({ ...fromRecipe(r), ...(FLASHING.includes(r.id) && { flashes: true }) }));
const FIRST = { id: NEW, name: 'New', layers: [{ block: 'background', strength: 0.6 }] };
/** What plays a recipe without an id of its own, and every one without a mood. */
export const STARTER = fromRecipe(FIRST);
const PLAYERS = new Map(MOODS.map(mood => [mood, fromRecipe({ ...FIRST, mood })]));

/** Whether somebody's own profile or recipe was measured: from then on it says whether it `flashes`, yes or no. */
export const isMeasured = ({ flashes }) => typeof flashes === 'boolean';
/** The same without what was measured. */
export const unmeasured = ({ flashes, ...entry }) => entry;

const checked = new WeakMap(); // the kept form of an own recipe -> what checkRecipe made of it
/** An own recipe as a show (catalogue.js), or null if it is no good. */
export function ownRecipe(kept) {
  if (!checked.has(kept)) checked.set(kept, checkRecipe(unmeasured(kept)).recipe);
  const good = checked.get(kept);
  return (
    good && {
      id: good.id,
      effect: PLAYERS.get(good.mood) ?? STARTER,
      params: { recipe: good },
      name: good.name,
      flashes: !!kept.flashes,
      measured: isMeasured(kept),
    }
  );
}

const MOST = 200;
/** The own recipes. `save()` is called after every change, and `note()` when something was found out about them. */
export function openRecipes(list, { save, note }) {
  return {
    list: () => list,
    take(lists) {
      list = lists;
    },
    /** A new one, or changes to one. Returns its id, or null if it is not a good recipe. */
    save({ id, flashes, ...recipe }) {
      const old = list.findIndex(r => r.id === id);
      if (old < 0) {
        if (list.length >= MOST) return null;
        id = 'r-' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
      }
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
      note();
    },
    forgetMeasured() {
      if (!list.some(isMeasured)) return;
      list = list.map(unmeasured);
      note();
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
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(rest))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
const LONGEST = 6000;
export function unpackRecipe(word) {
  if (word.length > LONGEST) return null;
  try {
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(word.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
    );
    return checkRecipe({ ...JSON.parse(text), id: NEW }).recipe;
  } catch (e) {
    return null;
  }
}
