/* The effects of web/effects/, for Node, loaded again when a file changes.
 *
 * Node keeps a module once it is loaded. So every load gives the files a new
 * version number in their address, and they are read afresh. If an edit does
 * not load, the last good effects stay.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = path.join(import.meta.dirname, '..', 'web');
const WEB_URL = pathToFileURL(WEB).href + '/';
let version = 0;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    return found.url.startsWith(WEB_URL) ? { ...found, url: `${found.url.split('?')[0]}?v=${version}` } : found;
  },
});

let effects = [], draw = null, layout = null, catalogue = null, flashing = null;
let own = {};                            // the owner's profiles and recipes
let loading = Promise.resolve();         // one at a time: they share the version number
/** Loads everything afresh, on the tree of that layout (without one: on the living-room tree). */
export function load(onLayout = layout) {
  const done = loading.then(async () => {
    version++;
    const [{ EFFECTS }, drawing, { default: livingRoom }, shows, flashes] = await Promise.all(
      ['effects/index.js', 'effects/draw.js', 'trees/living_room.js', 'app/catalogue.js', 'app/flashing.js'].map(file => import(WEB_URL + file)));
    drawing.useTree(onLayout || livingRoom);
    shows.setOwn(own);
    effects = EFFECTS; draw = drawing; layout = onLayout; catalogue = shows; flashing = flashes;
  });
  loading = done.catch(() => {});
  return done;
}

/** The catalogue (web/app/catalogue.js) with the effects as they are now. */
export function setOwn(next) { own = next; catalogue?.setOwn(own); }
export const find = id => catalogue.find(id);
export const shows = () => catalogue.shows();
export const isMeasuring = id => catalogue.isMeasuring(id);
/** Resolves to whether an effect flashes with these settings (web/app/flashing.js). */
export const flashes = (id, params, seconds, rest) => flashing.flashes(catalogue.find(id).effect, params, seconds, rest);

export const names = () => effects.map(e => e.id);
export const isEffect = id => effects.some(e => e.id === id);
/** How many LEDs string n (1, 2, ...) has in the layout. */
export const pointsOf = n => draw.strings()[n - 1]?.length ?? 0;
/** Draws an effect on string n: a function of the seconds since it started. */
export function drawing(id, params, n) {
  const effect = catalogue.find(id)?.effect;
  if (!effect) throw new Error('no effect ' + id);
  return pointsOf(n) ? draw.drawer(effect, params, n) : () => [];
}

/** Watches the files and calls back after each successful reload. */
export function onEdit(then, log) {
  let timer = null;
  const changed = () => {
    clearTimeout(timer);                 // an editor or git may write many files at once
    timer = setTimeout(() => load().then(then, e => log('effects not reloaded:', e.message)), 400);
  };
  for (const folder of ['effects', 'trees']) {
    // Not every system can watch files. Then an edit needs a restart.
    try { fs.watch(path.join(WEB, folder), { recursive: true }, changed).on('error', e => log('edits are not noticed:', e.message)); }
    catch (e) { log('edits are not noticed:', e.message); }
  }
}
