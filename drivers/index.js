/* Finds the drivers: every file in this folder is one, except this file and
 * those whose name starts with an underscore.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** All drivers. One that does not load is left out, so it cannot stop the others. */
export async function findDrivers(folder = import.meta.dirname, log = console.log) {
  const files = fs.readdirSync(folder).filter(f => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_')).sort();
  const drivers = [];
  for (const file of files) {
    try { drivers.push((await import(pathToFileURL(path.join(folder, file)).href)).default); }
    catch (e) { log(`driver ${file} does not load: ${e.message}`); }
  }
  return drivers;
}
