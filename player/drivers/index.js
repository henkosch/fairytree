/* Finds the drivers: every file in this folder is one, except this file and
 * those whose name starts with an underscore. Drivers of your own can also stay
 * outside the program: whoever opens the player says in which folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const isDriver = file => file.endsWith('.js') && file !== 'index.js' && !file.startsWith('_');
function filesIn(folder, log) {
  try {
    return fs.readdirSync(folder).filter(isDriver).sort();
  } catch (e) {
    log(`no drivers from ${folder}: ${e.message}`);
    return [];
  }
}
/** Where those are that come with the program. */
export const OURS = import.meta.dirname;
/** All drivers in these folders. One that does not load, or is none, is left out, so it cannot stop the others. */
export async function findDrivers(log = console.log, folders = [OURS]) {
  const drivers = [];
  for (const folder of folders.filter(Boolean)) {
    for (const file of filesIn(folder, log)) {
      try {
        const { default: driver } = await import(pathToFileURL(path.join(folder, file)).href);
        if (typeof driver?.id === 'string' && typeof driver.open === 'function') drivers.push(driver);
        else log(`${file} is no driver: it has no default export with an id and open()`);
      } catch (e) {
        log(`driver ${file} does not load: ${e.message}`);
      }
    }
  }
  return drivers;
}
