/* An effect's settings: what range makes sense, what was changed, and the
 * tempo, which most effects spread over many of their numbers.
 */
import { LIMITS, checkRecipe, cleanName } from '../effects/recipes/recipe.js';
import { renamed } from '../effects/former-names.js';
import { packRecipe, unpackRecipe } from './recipes.js';

export const isColour = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const isSeed = key => /(^|_)seed$/.test(key);
export const seeds = defaults => Object.keys(defaults).filter(isSeed);
/** The numbers a person can set, by name. */
export const numbers = defaults => Object.keys(defaults).filter(k => Number.isFinite(defaults[k]) && !isSeed(k));
export const colours = defaults => Object.keys(defaults).filter(k => isColour(defaults[k]));

// Higher is faster; the times (_s) are the other way round.
const PACE = /^(tempo|bpm)$|(^|_)(speed|rise|flow|swirl|wind|spin)(_leds)?$|_per_s$/;

const round = v => Number(v.toPrecision(4));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The range of a number: around the effect's own value, so nothing breaks however far it is dragged. */
export function limits(key, own) {
  if (Number.isInteger(own) && !/_(s|leds|deg)$/.test(key) && own < 60)
    return { min: Math.min(own, 1), max: Math.max(2, own * 3), step: 1 };
  // Around zero, for a lean to one side or the other.
  if (own < 0) return { min: round(own * 3), max: round(-own * 3), step: round((-own * 3) / 100) };
  // Below one it is a share of something, and more than all of it makes no sense.
  const max = own < 1 && !PACE.test(key) && !/_(s|leds)$/.test(key) ? Math.min(1, own * 3) : own * 3;
  return { min: round(own * 0.25), max: round(max), step: round((max - own * 0.25) / 200) };
}

/** Only what an effect has, within its range, whoever sent it: a link or a
 * server. `own` is what a profile makes of the effect's settings: what is the
 * same there is left out. */
export function tidy(params, defaults, own = defaults) {
  const out = {};
  for (const [key, v] of Object.entries(renamed(params, defaults))) {
    const own = Object.hasOwn(defaults, key) ? defaults[key] : undefined;
    if (key === 'recipe' && own) {
      const { recipe } = checkRecipe(v);
      if (recipe) out.recipe = recipe;
    } else if (isColour(own) && isColour(v)) out[key] = v.map(c => clamp(Math.round(c), 0, 255));
    else if (Number.isFinite(own) && Number.isFinite(v)) {
      if (isSeed(key)) {
        out[key] = clamp(Math.round(v), 0, 1e6);
        continue;
      }
      const { min, max } = limits(key, own);
      out[key] = clamp(v, min, max);
    }
  }
  return changed(out, own);
}
/** Only what differs from the effect's own. */
export const changed = (params, defaults) =>
  Object.fromEntries(Object.entries(params).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(defaults[k])));
/** All settings of what plays: the effect's own, a profile's, and what was tuned since. */
export const settings = ({ effect, base, params }) => ({ ...effect.defaults, ...base, ...params });
/** Whether two sets of parameters are the same, in whatever order. */
export const same = (a, b) => {
  const flat = o => JSON.stringify(Object.entries(o || {}).sort(([x], [y]) => (x < y ? -1 : 1)));
  return flat(a) === flat(b);
};

// Faster means shorter times and higher speeds. An effect with a beat or a
// tempo of its own has just that one number.
function paced(defaults) {
  for (const key of ['tempo', 'bpm']) if (Number.isFinite(defaults[key])) return [[key, 1]];
  return numbers(defaults).flatMap(key => (PACE.test(key) ? [[key, 1]] : /_s$/.test(key) ? [[key, -1]] : []));
}
export const TEMPO = { min: 0.5, max: 2, step: 0.05 };
/** How fast it plays: 1 is the effect's own tempo, null if it has none to change. */
export function tempo(params, defaults) {
  const [first] = paced(defaults);
  if (!first) return null;
  const [key, way] = first;
  return ((params[key] ?? defaults[key]) / defaults[key]) ** way;
}
/** The parameters at another tempo; what else was changed stays in proportion. */
export function atTempo(params, defaults, wanted) {
  const by = wanted / tempo(params, defaults);
  const out = { ...params };
  for (const [key, way] of paced(defaults)) out[key] = round((params[key] ?? defaults[key]) * by ** way);
  if (wanted === 1)
    for (const [key] of paced(defaults)) if (Math.abs(out[key] / defaults[key] - 1) < 0.001) delete out[key];
  return tidy(out, defaults);
}

const hex = c => c.map(v => v.toString(16).padStart(2, '0')).join('');
const unhex = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
export const toHex = c => '#' + hex(c);
export const fromHex = h => unhex(h.replace('#', ''));

/** A show as the end of an address: show=aurora_3d&low=00ff88&fold_s=4.2, and
 * with a name if it is a profile, which nobody else has. */
export const toLink = (id, params, name) =>
  new URLSearchParams({
    show: id,
    ...(name && { name }),
    ...Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, k === 'recipe' ? packRecipe(v) : isColour(v) ? hex(v) : round(v)]),
    ),
  }).toString();
/** The program in an address (panels/code/links.js), still packed, or null. */
export const codeIn = hash => /^#code=([\w-]+)(?:&|$)/.exec(hash)?.[1] ?? null;
/** Reads it back: { id, name, for }, or null. What does not fit the effect is left out by tidy(). */
export function fromLink(hash) {
  const said = new URLSearchParams(hash.replace(/^#/, ''));
  const id = said.get('show');
  if (!id) return null;
  const params = {};
  for (const [k, v] of said)
    if (k !== 'show' && k !== 'name')
      params[k] =
        k === 'recipe'
          ? { number: unpackRecipe(v) }
          : /^[0-9a-f]{6}$/i.test(v)
            ? { colour: unhex(v), number: Number(v) }
            : { number: parseFloat(v) };
  return {
    id,
    name: cleanName(said.get('name')).slice(0, LIMITS.name) || undefined,
    for: defaults =>
      tidy(
        Object.fromEntries(
          Object.entries(renamed(params, defaults)).map(([k, v]) => [k, isColour(defaults[k]) ? v.colour : v.number]),
        ),
        defaults,
      ),
  };
}
