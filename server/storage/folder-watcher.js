/* Notices what happens to the files of a folder. It simply looks every second:
 * not every system can say by itself that a file has changed, least of all for
 * a folder on another computer. */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../../shared/node/log.js';

const LOOK_MS = 1000;

/** What is in the folder: the names, and a text that is another one whenever something changed. */
async function lookInto(folder, ending) {
  const entries = await fs.promises.readdir(folder).catch(e => {
    // No folder is an empty one. Any other trouble says nothing about the files.
    if (e.code !== 'ENOENT') throw e;
    return [];
  });
  const names = entries.filter(name => name.endsWith(ending)).sort();
  const stats = await Promise.all(names.map(name => fs.promises.stat(path.join(folder, name)).catch(() => null)));
  return { names, signature: JSON.stringify(names.map((name, i) => [name, stats[i]?.mtimeMs, stats[i]?.size])) };
}

/** Awaits `changed(names)` when the files that end like this are other ones than the last time, or when
 * `isDue()` says so. If that resolves to false, the files could not all be read, and it is asked again. */
export function watchFolder(folder, { ending, changed, isDue }) {
  let last = '';                         // what the folder looked like a moment ago
  let done = '';                         // and when `changed` was called with success
  let timer = null;
  let closed = false;
  let trouble = '';

  async function look() {
    try {
      const { names, signature } = await lookInto(folder, ending);
      if (closed) return;                // whoever goes on with the folder may have changed it by now
      // Only what stands still for a moment: an editor may be writing.
      if (signature === last && (signature !== done || isDue())) {
        done = signature;
        if (await changed(names) === false) done = '';
      }
      last = signature;
      trouble = '';
    } catch (e) {
      if (trouble !== e.message) log(path.basename(folder) + ':', e.message);
      trouble = e.message;
    }
    if (!closed) timer = setTimeout(look, LOOK_MS);
  }
  timer = setTimeout(look, 0);
  return {
    /** Whatever the files say, they have to be looked at again. */
    again() { done = ''; },
    close() {
      closed = true;
      clearTimeout(timer);
    },
  };
}
