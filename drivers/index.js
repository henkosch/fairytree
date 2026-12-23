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

/** Which lights an entry of strings.json means, by where they are. One controller may have several strings at the
 * same address: then `universe` or `first` tells them apart. */
export const placeOf = ({ driver, address, universe, first }) => [driver, address, universe, first].join(' ');

const isDriver = file => file.endsWith('.js') && file !== 'index.js' && !file.startsWith('_');
function filesIn(folder, log) {
  try {
    return fs.readdirSync(folder).filter(isDriver).sort();
  } catch (e) {
    log(`no drivers from ${folder}: ${e.message}`);
    return [];
  }
}
/** All drivers. One that does not load is left out, so it cannot stop the others. */
export async function findDrivers(log = console.log, folders = [import.meta.dirname, process.env.TREE_DRIVERS]) {
  const drivers = [];
  for (const folder of folders.filter(Boolean)) {
    for (const file of filesIn(folder, log)) {
      try {
        const { default: driver } = await import(pathToFileURL(path.join(folder, file)).href);
        drivers.push(driver);
      } catch (e) {
        log(`driver ${file} does not load: ${e.message}`);
      }
    }
  }
  return drivers;
}
