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
let version = 1;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    return found.url.startsWith(WEB_URL) ? { ...found, url: `${found.url.split('?')[0]}?v=${version}` } : found;
  },
});

let effects = [];
const load = async () => { effects = (await import(WEB_URL + 'effects/index.js')).EFFECTS; };
await load();

export const names = () => effects.map(e => e.id);
export const find = id => effects.find(e => e.id === id);

/** Watches the files and calls back after each successful reload. */
export function onEdit(then) {
  let timer = null;
  fs.watch(WEB, { recursive: true }, (event, file) => {
    if (!file || !(file.startsWith('effects') || file === 'ledmap.js')) return;
    clearTimeout(timer);                 // an editor or git may write many files at once
    timer = setTimeout(async () => {
      version++;
      try { await load(); then(); } catch (e) { console.log('effects not reloaded:', e.message); }
    }, 400);
  });
}
