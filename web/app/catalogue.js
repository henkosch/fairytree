/* Everything that can be put on the tree, by id. The page and the player ask
 * here, and never look inside an id.
 *
 *   candles     an effect
 *   p-...       a profile: an effect with settings and a name of its own
 *   r-...       a recipe, an effect made of layers: ours, or somebody's own (recipes.js)
 *
 * The page and the server hand in the own ones with setOwn(). Own code effects
 * (own-...) have their place in find() and shows() too.
 */
import { EFFECTS } from '../effects/index.js';
import { READY_RECIPES, findRecipe } from './recipes.js';
import { fastest, tidy } from './settings.js';

/** Patterns for measuring the tree: they can be played, but nobody chooses them for their looks. */
const MEASURING = ['levels', 'space', 'scan', 'calibrate'];
export const isMeasuring = id => MEASURING.includes(id);

let own = { profiles: [], recipes: [] };
export function setOwn({ profiles = [], recipes = [] }) { own = { profiles, recipes }; }

/** What an id stands for, or null if there is no such show:
 *   effect   what draws it
 *   params   the settings it changes of the effect's own
 *   name     what its owner called it; an effect has its name in the texts
 *   flashes  whether it flashes. A profile not measured yet is judged by its tempo */
export function find(id) {
  const effect = EFFECTS.find(e => e.id === id);
  if (effect) return { id, effect, params: {}, flashes: !!effect.flashes };
  if (id?.startsWith?.('r-')) return findRecipe(id, own.recipes);
  const profile = own.profiles.find(p => p.id === id), of = profile && EFFECTS.find(e => e.id === profile.effect);
  if (!of) return null;
  // The effect may have changed since the profile was saved: what fits is used.
  const params = tidy(profile.params, of.defaults);
  return { id, effect: of, params, name: String(profile.name), flashes: profile.flashes ?? (!!of.flashes || fastest(params, of.defaults) > 1) };
}
/** All settings of a show, before anybody tunes it. */
export const settingsOf = ({ effect, params }) => ({ ...effect.defaults, ...params });

/** Everything to choose from, in the order the page shows it: own recipes, the
 * newest first, the effects, each with its profiles behind it, and our recipes. */
export const shows = () => [...own.recipes.map(r => r.id).reverse(),
  ...EFFECTS.filter(e => !isMeasuring(e.id)).flatMap(e => [e.id, ...own.profiles.filter(p => p.effect === e.id).map(p => p.id)]), ...READY_RECIPES].map(find).filter(Boolean);
