/* A show, as it plays: { id, effect, base, params, name }. `base` is what a profile
 * makes of the effect's settings, `params` only what was tuned on top of that.
 */
import { strings } from '../../effects/engine/draw.js';
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { tidy } from '../../effects/engine/catalogue/settings.js';
import { titleOf } from '../ui/names.js';

const DARK = {
  id: null,
  defaults: {},
  colors: (time, settings) => strings()[settings.string - 1].map(() => [0, 0, 0]),
};
/** The lights are off. */
export const OFF = { id: null, effect: DARK, base: {}, params: {} };

/** Which show it is, with these changes, or null if there is none. */
export function showOf(id, params) {
  if (id === null) return OFF;
  const show = find(id);
  if (!show) return null;
  const { effect } = show;
  const usual = { ...effect.defaults, ...show.params };
  const name = show.titles ? undefined : show.name;
  return { id, effect, base: show.params, name, params: tidy(params, effect.defaults, usual) };
}

/** What it is called: a recipe that is not saved yet has its name in itself. */
export const nameOf = show => show.name || (show.id === NEW && show.params.recipe?.name) || titleOf(show.id);
