/* What one can go back to with the buttons beside the name of what plays: a step of
 * the past (playback-history.js). It is a show, { key, id, params }, a program, { key, work, name, text }, or a light
 * show, { key, lightShow, name, seconds, at_s, told_ms }: its id, where it was, and when the tree said that; null for one
 * that stood still there.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { same, settings } from '../../effects/engine/catalogue/settings.js';
import { changesTo } from '../own/drafts.js';
import { t } from '../ui/i18n.js';
import { spoken, titleOf } from '../ui/names.js';
import { works } from '../own/works.js';
import { memory } from '../data/storage.js';

const LOOKED_MS = 1000; // so long the list of the programs counts, before it is looked through again
const ENDS_S = 1; // so near its end a light show has ended by itself

/** Whether it is a program and not a show. */
export const isProgram = step => typeof step.text === 'string';
/** Whether it is a light show (docs/contracts/light-shows.md). */
export const isLightShow = step => typeof step?.lightShow === 'string';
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
/** A step from the light show that the tree says it plays. */
export function lightShowStep({ id, name, seconds, at_s, phase }) {
  return { key: `light show ${id}`, lightShow: id, name, seconds, at_s, told_ms: phase === 'playing' ? Date.now() : null };
}
/** The same light show as it is left just now: it has gone on since the tree said where it was. One that has ended by
 * itself begins anew. */
export function leftNow(step) {
  if (step.told_ms === null) return step;
  const at_s = step.at_s + Math.max(0, Date.now() - step.told_ms) / 1000;
  return { ...step, at_s: at_s < step.seconds - ENDS_S ? at_s : 0, told_ms: null };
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
  if (isLightShow(step)) return spoken(step.name);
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
/** Whether it is still there and may be played, as far as one can know without trying: of a light show nothing. */
export function isThere(step, { mayFlash }) {
  if (isLightShow(step)) return true;
  if (isProgram(step)) return !step.stored || isStored(step.work);
  if (step.id === NEW) return !step.drafted || isDrafted(step.params.recipe?.name);
  const show = find(step.id);
  if (!show) return false;
  return mayFlash || !show.flashes || show.measured === false;
}
