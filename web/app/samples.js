/* The sample trees somebody made: kept in this browser, each with a name.
 *   { id, name, own, fir, baubles, table }     as in screen.js
 */
import { nextName } from './names.js';
import { memory } from './storage.js';
import { pictureOf, tidyScreen } from '../shared/screen.js';

export const MOST_SAMPLES = 20;
/** What the picture shows when it is this one. */
const shownAs = one => tidyScreen({ ...one, tree: 'own' });
const kept = ({ id, name, own, fir, baubles, table }) => ({ id, name, own, fir, baubles, table });
const newId = () => 's-' + Math.random().toString(36).slice(2, 10);

/** The list, in the order they were made: each as the picture shows it. */
export const samples = () =>
  memory
    .get('samples')
    .map(shownAs)
    .filter((one, i, all) => one.id && one.own && all.findIndex(other => other.id === one.id) === i)
    .slice(0, MOST_SAMPLES);
/** Whether this browser had no room for the last change. */
export let unkept = false;
const store = list => {
  unkept = !memory.set({ samples: list.map(kept) });
};

/** Keeps one that was changed. */
export const saveSample = one => store(samples().map(other => (other.id === one.id ? one : other)));
/** A new one with these settings, called `say(n)` with a free number unless it has a name that
 * is not taken. Returns what the picture then shows, or null if there are too many. */
export function addSample({ name, ...settings }, say, id = newId()) {
  const list = samples();
  const names = list.map(one => one.name);
  if (list.length >= MOST_SAMPLES) return null;
  const one = shownAs({ ...settings, id, name: name && !names.includes(name) ? name : nextName(say, names) });
  store([...list, one]);
  return one;
}
export const removeSample = id => store(samples().filter(one => one.id !== id));

/** What the picture shows when the page opens. A sample may have been changed
 * or removed in another tab meanwhile. */
export function remembered(screen) {
  if (!screen.id) return screen;
  return samples().find(one => one.id === screen.id) ?? { ...screen, id: null };
}
/** Before the samples had names there was one arrangement, kept with the choice of the
 * tree. It becomes the first of them. Returns what the picture shows from now on. */
export function takeOverFirst(screen, say) {
  const stored = memory.get('screen');
  if (!stored?.own || 'id' in stored || memory.get('samples').length) return screen;
  const old = tidyScreen(stored);
  const { kind } = pictureOf({ ...old, tree: 'own' }).looks;
  const one = addSample({ own: old.own, fir: kind, baubles: old.baubles }, say, 's-first');
  memory.set({ screen: old.tree === 'own' ? one : { ...old, own: null } });
  // A link may have brought another tree for this visit.
  return screen.tree === 'own' && !screen.name && JSON.stringify(screen.own) === JSON.stringify(old.own) ? one : screen;
}
