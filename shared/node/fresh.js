/* The effects and what they are built on, loaded again when a file changes: whoever
 * works on an effect sees it on the tree and on the page without a new start.
 *
 * Node keeps a module once it is loaded. So every load gives the files a new
 * version number in their address, and they are read afresh. If an edit does
 * not load, the last good ones stay.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.join(import.meta.dirname, '..', '..');
const ROOT_URL = pathToFileURL(ROOT).href + '/';
/** What is read afresh. What only Node uses is there once. */
const isRead = url => url.startsWith(ROOT_URL) && /^(?:effects|shared(?!\/node))\//.test(url.slice(ROOT_URL.length));
/** An editor or git may write many files at once: they are loaded when it is quiet for so long. */
const QUIET_MS = 400;

let version = 1;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    if (!isRead(found.url)) return found;
    return { ...found, url: `${found.url.split('?')[0]}?v=${version}` };
  },
});

/** Who uses such files in this process: [{ files, use }]. */
const users = [];
let loading = Promise.resolve();         // one at a time: they share the version number
const modulesOf = ({ files }) => Promise.all(files.map(file => import(ROOT_URL + file)));

/** Loads these files of the program, and calls `use(modules)`: now, and whenever they were read afresh. */
export async function loadFresh(files, use) {
  const user = { files, use };
  use(await modulesOf(user));
  users.push(user);
}
/** Reads all of them afresh. Either everybody gets the new ones, or nobody. */
function loadAgain() {
  const loaded = loading.then(async () => {
    version++;
    const modules = await Promise.all(users.map(modulesOf));
    users.forEach(({ use }, i) => use(modules[i]));
  });
  loading = loaded.catch(() => {});
  return loaded;
}

/** Watches the files and calls back after each successful reload. */
export function onEdit(then, log) {
  let timer = null;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => loadAgain().then(then, e => log('effects not reloaded:', e.message)), QUIET_MS);
  };
  // Not every system can watch files. Then an edit needs a restart.
  const unnoticed = e => log('edits are not noticed:', e.message);
  for (const folder of ['effects', 'shared/trees']) {
    try {
      fs.watch(path.join(ROOT, folder), { recursive: true }, changed).on('error', unnoticed);
    } catch (e) { unnoticed(e); }
  }
}
