/* The effects that come with the program (web/effects/), for Node, loaded again
 * when a file changes.
 *
 * Node keeps a module once it is loaded. So every load gives the files a new
 * version number in their address, and they are read afresh. If an edit does
 * not load, the last good effects stay.
 *
 * The effects know one tree at a time. For another tree beside the one in use
 * all of them are loaded once more.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import livingRoom from '../web/trees/living_room.js';
import { directRun } from './direct.js';

const WEB = path.join(import.meta.dirname, '..', 'web');
const WEB_URL = pathToFileURL(WEB).href + '/';
/** An editor or git may write many files at once: they are loaded when it is quiet for so long. */
const QUIET_MS = 400;

let version = 0;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    if (!found.url.startsWith(WEB_URL)) return found;
    return { ...found, url: `${found.url.split('?')[0]}?v=${version}` };
  },
});

let loading = Promise.resolve();         // one at a time: they share the version number
/** Loads all effects afresh and puts the tree of that layout up in them (without one: the living-room tree).
 * A layout that cannot be used is an error. */
export function openEffects(layout) {
  const opened = loading.then(async () => {
    version++;
    const files = ['effects/draw.js', 'shared/catalogue.js', 'shared/inside.js'];
    const [draw, catalogue, { openInside }] = await Promise.all(files.map(file => import(WEB_URL + file)));
    draw.useTree(layout || livingRoom);
    return {
      layout: layout || livingRoom,
      catalogue,
      strings: draw.strings,
      /** What draws one of ours, by its id (run.js). */
      run(id) {
        const show = catalogue.find(id);
        if (!show) throw new Error('no effect ' + id);
        return directRun(show.effect, { draw, openInside });
      },
    };
  });
  loading = opened.catch(() => {});
  return opened;
}

let now = null;                          // the effects in use, as openEffects gives them
let own = {};                            // the owner's profiles and recipes
/** Loads everything afresh, on the tree of that layout, and uses it from then on. */
export async function load(layout = now?.layout) {
  const next = await openEffects(layout);
  next.catalogue.setOwn(own);
  now = next;
}
export const inUse = () => now;
export function setOwn(lists) {
  own = lists;
  now?.catalogue.setOwn(own);
}
// The catalogue (web/shared/catalogue.js), with the effects as they are now.
export const find = id => now.catalogue.find(id);
export const shows = () => now.catalogue.shows();
export const isMeasuring = id => now.catalogue.isMeasuring(id);
export const strings = () => now.strings();
/** How many LEDs string n (1, 2, ...) has in the layout. */
export const pointsOf = n => strings()[n - 1]?.length ?? 0;

/** Watches the files and calls back after each successful reload. */
export function onEdit(then, log) {
  let timer = null;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().then(then, e => log('effects not reloaded:', e.message)), QUIET_MS);
  };
  // Not every system can watch files. Then an edit needs a restart.
  const unnoticed = e => log('edits are not noticed:', e.message);
  for (const folder of ['effects', 'trees']) {
    try {
      fs.watch(path.join(WEB, folder), { recursive: true }, changed).on('error', unnoticed);
    } catch (e) { unnoticed(e); }
  }
}
