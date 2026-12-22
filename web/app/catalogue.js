/* Everything that can be put on the tree, by id. The page and the player ask
 * here, and never look inside an id.
 *
 *   candles     an effect
 *   p-...       a profile: an effect with settings and a name of its own
 *   r-...       a recipe, an effect made of layers: ours, or somebody's own (recipes.js)
 *   own-...     an effect somebody wrote, a file in data/effects/ (own-effects.js)
 *
 * The page and the server hand in the own ones with setOwn(). A new kind of own
 * show is a line in OWN.
 */
import { EFFECTS } from '../effects/index.js';
import { READY, STARTER, ownRecipe } from './recipes.js';
import { fastest, tidy } from './settings.js';

/** Patterns for measuring the tree: they can be played, but nobody chooses them for their looks. */
const MEASURING = ['levels', 'space', 'scan', 'calibrate'];
export const isMeasuring = id => MEASURING.includes(id);

const OURS = [...EFFECTS, ...READY];
const played = id => builtIn(id) ?? own.effects?.find(e => e.id === id)?.effect;
const builtIn = id => OURS.find(e => e.id === id) || (id === STARTER.id ? STARTER : undefined);
/** How each kind of own show becomes one: what find() returns, or null if it cannot be played. */
const OWN = {
  profiles({ id, name, effect, params, flashes }) {
    const of = played(effect);
    if (!of) return null;
    // The effect may have changed since the profile was saved: what fits is used.
    const fits = tidy(params, of.defaults);
    return { id, effect: of, params: fits, name: String(name), flashes: flashes ?? (!!of.flashes || fastest(fits, of.defaults) > 1) };
  },
  recipes: ownRecipe,
  effects: ({ id, effect, titles, stories, flashes }) => ({ id, effect, params: {}, name: titles.en ?? Object.values(titles)[0], titles, stories, flashes: !!flashes }),
};
let own = {};
/** The lists of own shows, by kind: { profiles: [...] }. Other things in it do not matter. */
export function setOwn(lists) { own = lists; }
/** Those that can be played. */
const ownShows = () => Object.keys(OWN).flatMap(kind => (own[kind] || []).map(OWN[kind])).filter(Boolean);

/** What an id stands for, or null if there is no such show:
 *   effect   what draws it
 *   params   the settings it changes of the effect's own
 *   name     what its owner called it. What has none is ours, and has its name in the texts
 *   titles, stories   of an effect somebody wrote, by language: { en: '...' }
 *   flashes  whether it flashes. A profile not measured yet is judged by its tempo */
export function find(id) {
  const effect = builtIn(id);
  if (effect) return { id, effect, params: {}, flashes: !!effect.flashes };
  const kind = Object.keys(OWN).find(k => own[k]?.some(x => x.id === id));
  return kind ? OWN[kind](own[kind].find(x => x.id === id)) : null;
}
/** All settings of a show, before anybody tunes it. */
export const settingsOf = ({ effect, params }) => ({ ...effect.defaults, ...params });

/** Everything to choose from, in the order the page shows it: first what somebody
 * made, the newest before the others, then ours, each with its profiles after it. */
export function shows() {
  const mine = ownShows(), ours = OURS.filter(e => !isMeasuring(e.id));
  return [...mine.filter(s => !OURS.includes(s.effect)).reverse(), ...ours.flatMap(e => [find(e.id), ...mine.filter(s => s.effect === e)])];
}
