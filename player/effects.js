/* The effects of web/effects/, for Node, loaded again when a file changes.
 *
 * Node keeps a module once it is loaded. So every load gives the files a new
 * version number in their address, and they are read afresh. If an edit does
 * not load, the last good effects stay.
 *
 * Effects somebody wrote (data/effects/) come here as text, with the server's
 * word that they work (server/own-effects.js). So all processes and browsers
 * draw exactly the same, whatever happens to the file meanwhile.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = path.join(import.meta.dirname, '..', 'web');
const WEB_URL = pathToFileURL(WEB).href + '/';
let version = 0;
const sources = new Map();               // address -> text of the own effects just being loaded
registerHooks({
  resolve(name, context, next) {
    if (name === 'magic-fairy-tree') return { url: `${WEB_URL}effects/helpers.js?v=${version}`, format: 'module', shortCircuit: true };
    if (sources.has(name)) return { url: name, format: 'module', shortCircuit: true };
    if (/\?own=/.test(context.parentURL)) {
      const { search } = new URL(context.parentURL), url = new URL(name, context.parentURL).href + search;
      if (name.startsWith('./') && sources.has(url)) return { url, format: 'module', shortCircuit: true };
      throw new Error(`cannot import '${name}': an effect can use 'magic-fairy-tree' and files beside it that begin with an underscore`);
    }
    const found = next(name, context);
    return found.url.startsWith(WEB_URL) ? { ...found, url: `${found.url.split('?')[0]}?v=${version}` } : found;
  },
  load: (url, context, next) => (sources.has(url) ? { format: 'module', source: sources.get(url), shortCircuit: true } : next(url, context)),
});

let effects = [], draw = null, layout = null, catalogue = null, flashing = null;
let own = {};                            // the owner's profiles and recipes
let loading = Promise.resolve();         // one at a time: they share the version number
/** Reads all the files afresh, puts the tree of that layout up in them, and hands them to `then`. */
function read(onLayout, then) {
  const done = loading.then(async () => {
    version++;
    const [{ EFFECTS }, drawing, { default: livingRoom }, shows, flashes] = await Promise.all(
      ['effects/index.js', 'effects/draw.js', 'trees/living_room.js', 'app/catalogue.js', 'app/flashing.js'].map(file => import(WEB_URL + file)));
    drawing.useTree(onLayout || livingRoom);
    return then({ EFFECTS, drawing, shows, flashes });
  });
  loading = done.catch(() => {});
  return done;
}
/** Loads everything afresh, on the tree of that layout (without one: on the living-room tree). */
export const load = (onLayout = layout) => read(onLayout, now => {
  now.shows.setOwn(own);
  effects = now.EFFECTS; draw = now.drawing; layout = onLayout; catalogue = now.shows; flashing = now.flashes;
});
/** The effects know one tree at a time. This is a second copy of ours on another
 * tree, beside the one in use: resolves to its flashes(), the same as below. */
export const flashesOn = onLayout => read(onLayout, ({ shows, flashes }) => (id, ...how) => flashes.flashes(shows.find(id).effect, ...how));

/** The catalogue (web/app/catalogue.js) with the effects as they are now. */
export function setOwn(next) { own = next; catalogue?.setOwn(own); }
export const find = id => catalogue.find(id);
/** Loads an own effect: { id, file, folder, version, files: { name: text } }. Returns what
 * web/app/own-effects.js makes of it; from then on it can be drawn. */
export async function loadOwn({ id, file, folder, version: made, files }) {
  // With the version of our own files, so it uses the same tree as everything else.
  const before = own.effects?.find(e => e.id === id && e.key === `${made}.${version}`);
  if (before) return before;
  const base = pathToFileURL(folder).href + '/', query = `?own=${made}.${version}`, address = name => base + name + query;
  for (const [name, text] of Object.entries(files)) sources.set(address(name), text);
  try {
    const [module, { ownEffect }] = await Promise.all([import(address(file)), import(WEB_URL + 'app/own-effects.js')]);
    const one = { id, key: `${made}.${version}`, ...ownEffect(id, module) };
    setOwn({ ...own, effects: [...(own.effects || []).filter(e => e.id !== id), one] });
    return one;
  } finally { for (const name of Object.keys(files)) sources.delete(address(name)); }
}
export const shows = () => catalogue.shows();
export const isMeasuring = id => catalogue.isMeasuring(id);
/** Where in the effect an error happened: { file, line }, as far as it says. */
export function placeOf(e, { files }) {
  const [, file, line] = /([\w-]+\.js)\?own=[\w.]+:(\d+)/.exec(e.stack) || [];
  if (file) return { file, line: Number(line) };
  if (!(e instanceof SyntaxError)) return {};
  // Node keeps the place of a spelling mistake to itself, unless asked this way.
  for (const [name, text] of Object.entries(files)) {
    const { stderr } = spawnSync(process.execPath, ['--input-type=module', '--check', '-'], { input: text, encoding: 'utf8' }), at = /^\[stdin\]:(\d+)/m.exec(stderr);
    if (at) return { file: name, line: Number(at[1]) };
  }
  return {};
}

/** Resolves to whether an effect flashes with these settings (web/app/flashing.js). */
export const flashes = (id, params, seconds, rest) => flashing.flashes(catalogue.find(id).effect, params, seconds, rest);

export const strings = () => draw.strings();
export const names = () => effects.map(e => e.id);
export const isEffect = id => effects.some(e => e.id === id);
/** How many LEDs string n (1, 2, ...) has in the layout. */
export const pointsOf = n => draw.strings()[n - 1]?.length ?? 0;
/** Draws an effect on string n: a function of the seconds since it started. */
export function drawing(id, params, n) {
  const show = catalogue.find(id);
  if (!show) throw new Error('no effect ' + id);
  return pointsOf(n) ? draw.drawer(show.effect, { ...show.params, ...params }, n) : () => [];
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
