/* Finds the drivers: every file in this folder is one, except this file and
 * those whose name starts with an underscore. Drivers of your own can also stay
 * outside the program: the server looks into data/drivers/ too, and tells its
 * players with TREE_DRIVERS where that is.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Whether two ids mean the same lights. One of them may be only the end of the
 * other: that is how the program before 1.0 kept them. */
export function sameId(a, b) {
  const [x, y] = [a, b].map(id => String(id ?? '').toLowerCase());
  return !!x && !!y && (x.endsWith(y) || y.endsWith(x));
}

/** All drivers. One that does not load is left out, so it cannot stop the others. */
export async function findDrivers(log = console.log, folders = [import.meta.dirname, process.env.TREE_DRIVERS]) {
  const drivers = [];
  for (const folder of folders.filter(Boolean)) {
    try {
      for (const file of fs.readdirSync(folder).filter(f => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_')).sort()) {
        try { drivers.push((await import(pathToFileURL(path.join(folder, file)).href)).default); }
        catch (e) { log(`driver ${file} does not load: ${e.message}`); }
      }
    } catch (e) { log(`no drivers from ${folder}: ${e.message}`); }
  }
  return drivers;
}
