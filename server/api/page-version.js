/* Which version of the page the server has. A page that has been open for days
 * sees by it that there is a newer one, and loads that (frontend/shell/page-update.js). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PAGE_FOLDERS } from './guard.js';

/** Videos and pictures of the effects: a new one is no reason to load the page again. And what no browser gets. */
const LEFT_OUT = ['frontend/clips', 'shared/node'].map(path.normalize);

/** A few letters that change with any file of the page. `root`: the folder of the program. */
export function pageVersion(root) {
  const isPart = file => !LEFT_OUT.some(folder => file === folder || file.startsWith(folder + path.sep));
  const within = folder => fs.readdirSync(path.join(root, folder), { recursive: true }).map(file => path.join(folder, file));
  const files = PAGE_FOLDERS.flatMap(within).filter(isPart).sort();
  const hash = createHash('sha1');
  for (const file of files) {
    const about = fs.statSync(path.join(root, file));
    if (about.isFile()) hash.update(`${file} ${about.size} ${Math.round(about.mtimeMs)}\n`);
  }
  return hash.digest('hex').slice(0, 10);
}
