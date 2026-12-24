/* The effects that come with the program (effects/), for Node, loaded again
 * when a file changes, and the tree they stand on.
 *
 * Node keeps a module once it is loaded. So every load gives the files a new
 * version number in their address, and they are read afresh. If an edit does
 * not load, the last good effects stay.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import livingRoom from '../shared/trees/living_room.js';
import { directRun } from './direct.js';

const ROOT = path.join(import.meta.dirname, '..');
const ROOT_URL = pathToFileURL(ROOT).href + '/';
/** What is read afresh: the effects, and all they are built on. What only Node uses is there once. */
const isRead = url => url.startsWith(ROOT_URL) && /^(?:effects|shared(?!\/node))\//.test(url.slice(ROOT_URL.length));
/** An editor or git may write many files at once: they are loaded when it is quiet for so long. */
const QUIET_MS = 400;

let version = 0;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    if (!isRead(found.url)) return found;
    return { ...found, url: `${found.url.split('?')[0]}?v=${version}` };
  },
});

let now;                                 // the modules in use: { draw, catalogue, openInside }
let layout = livingRoom;                 // of the tree in use
let own = {};                            // the owner's profiles and recipes
let loading = Promise.resolve();         // one at a time: they share the version number
/** Reads all files afresh and uses them from then on. */
function load() {
  const loaded = loading.then(async () => {
    version++;
    const files = ['effects/engine/draw.js', 'effects/engine/catalogue/catalogue.js', 'effects/engine/inside.js'];
    const [draw, catalogue, { openInside }] = await Promise.all(files.map(file => import(ROOT_URL + file)));
    draw.useTree(layout);
    catalogue.setOwn(own);
    now = { draw, catalogue, openInside };
  });
  loading = loaded.catch(() => {});
  return loaded;
}
await load();

/** Puts the tree of a layout into use (without one: the living-room tree). One that cannot be used is
 * an error, and the tree stays as it was. */
export function useLayout(next) {
  now.draw.useTree(next ?? livingRoom);
  layout = next ?? livingRoom;
}
export const layoutInUse = () => layout;
export const strings = () => now.draw.strings();
/** How many LEDs string n (1, 2, ...) has in the layout. */
export const pointsOf = n => strings()[n - 1]?.length ?? 0;

/** What draws one of ours, by its id, on the tree of a layout (run.js). */
export function runOf(id, on) {
  const show = find(id);
  if (!show) throw new Error('no effect ' + id);
  return directRun(show.effect, on, now);
}

// The catalogue (effects/engine/catalogue/catalogue.js), with the effects as they are now.
export function setOwn(lists) {
  own = lists;
  now.catalogue.setOwn(own);
}
export const find = id => now.catalogue.find(id);
export const shows = () => now.catalogue.shows();
export const isMeasuring = id => now.catalogue.isMeasuring(id);

/** Watches the files and calls back after each successful reload. */
export function onEdit(then, log) {
  let timer = null;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().then(then, e => log('effects not reloaded:', e.message)), QUIET_MS);
  };
  // Not every system can watch files. Then an edit needs a restart.
  const unnoticed = e => log('edits are not noticed:', e.message);
  for (const folder of ['effects', 'shared/trees']) {
    try {
      fs.watch(path.join(ROOT, folder), { recursive: true }, changed).on('error', unnoticed);
    } catch (e) { unnoticed(e); }
  }
}
