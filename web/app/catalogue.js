/* Everything that can be put on the tree, by id. The page and the player ask
 * here, and never look inside an id.
 */
import { EFFECTS } from '../effects/index.js';
import { READY_RECIPES, findRecipe } from './recipes.js';

/** Patterns for measuring the tree: they can be played, but nobody chooses them for their looks. */
const MEASURING = ['levels', 'space', 'scan', 'calibrate'];

let own = { recipes: [] };
/** The page and the server hand in the owner's recipes. */
export function setOwn({ recipes = [] }) { own = { recipes }; }

/** What an id stands for, or null if there is no such show:
 *   effect   what draws it
 *   params   the settings it changes of the effect's own
 *   name     what its owner called it; an effect has its name in the texts */
export function find(id) {
  const effect = EFFECTS.find(e => e.id === id);
  return effect ? { id, effect, params: {} } : findRecipe(id, own.recipes);
}
/** Everything to choose from, in the order the page shows it: the own ones first, the newest before the others. */
export const shows = () => [...own.recipes.map(r => r.id).reverse(), ...EFFECTS.filter(e => !MEASURING.includes(e.id)).map(e => e.id), ...READY_RECIPES].map(find).filter(Boolean);
