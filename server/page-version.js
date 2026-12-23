/* Which version of the page the server has. A page that has been open for days
 * sees by it that there is a newer one, and loads that (web/app/shell/newer.js). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Videos and pictures of the effects: a new one is no reason to load the page again. */
const CLIPS = 'clips';

/** A few letters that change with any file of the page. `web`: the folder of these files. */
export function pageVersion(web) {
  const isPart = file => file !== CLIPS && !file.startsWith(CLIPS + path.sep);
  const files = fs.readdirSync(web, { recursive: true }).filter(isPart).sort();
  const hash = createHash('sha1');
  for (const file of files) {
    const about = fs.statSync(path.join(web, file));
    if (about.isFile()) hash.update(`${file} ${about.size} ${Math.round(about.mtimeMs)}\n`);
  }
  return hash.digest('hex').slice(0, 10);
}
