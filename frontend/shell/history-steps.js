/* What one can go back to with the buttons beside the name of what plays: a step of
 * the past (playback-history.js). It is a show, { key, id, params }, or a program, { key, work, name, text }.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { same, settings } from '../../effects/engine/catalogue/settings.js';
import { changesTo } from '../own/drafts.js';
import { t } from '../ui/i18n.js';
import { titleOf } from '../ui/names.js';
import { works } from '../own/works.js';
import { memory } from '../data/storage.js';

const LOOKED_MS = 1000; // so long the list of the programs counts, before it is looked through again

/** Whether it is a program and not a show. */
export const isProgram = step => typeof step.text === 'string';
const isDrafted = name => memory.get('drafts').some(draft => draft.recipe?.name === name);
/** A step from what plays. A recipe that is being written has no id of its own yet: it goes by its name. */
export function stepOf({ id, params }) {
  if (id === NEW) {
    const name = params.recipe?.name;
    return { key: `new ${name}`, id, params, drafted: isDrafted(name) };
  }
  // `mine`: these are the changes this browser keeps, and not those of a link or of another phone.
  return { key: id, id, params, mine: same(params, changesTo(id) ?? {}) };
}
/** The same picture under another name: it was just saved. */
export function isSaved(step, show) {
  const was = step.id && find(step.id);
  if (!was || was.effect !== show.effect) return false;
  const before = settings({ effect: was.effect, base: was.params, params: step.params });
  const now = settings(show);
  return before.recipe ? same(before.recipe.layers, now.recipe?.layers) : same(before, now);
}
export function nameOf(step) {
  if (isProgram(step)) return step.name || t('playing.program');
  return step.id === NEW ? step.params.recipe?.name : titleOf(step.id);
}

// Looking through all programs takes a moment, and while somebody drags a slider this is asked all the time.
let programs = { at: -Infinity, keys: new Set() };
/** Whether the program with that key is kept in this browser. */
export function isStored(key) {
  if (performance.now() - programs.at > LOOKED_MS) {
    const trusted = works().filter(work => work.trusted);
    programs = { at: performance.now(), keys: new Set(trusted.map(work => work.key)) };
  }
  return programs.keys.has(key);
}
/** Whether it is still there and may be played, as far as one can know without trying. */
export function isThere(step, { mayFlash }) {
  if (isProgram(step)) return !step.stored || isStored(step.work);
  if (step.id === NEW) return !step.drafted || isDrafted(step.params.recipe?.name);
  const show = find(step.id);
  if (!show) return false;
  return mayFlash || !show.flashes || show.measured === false;
}
