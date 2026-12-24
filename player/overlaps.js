/* Two strings that write to the same part of a controller would fight over it: two
 * players, one set of LEDs. The setup refuses that (server/setup.js). But the files may say
 * so all the same, from an older version or changed by hand. Then the later one is
 * set aside: it stays in the files as it is, but nobody plays on it, and the page
 * says why (`overlaps`).
 *
 * The supervisor gets it as a string whose driver does not exist, and never starts
 * a player for it. So it keeps its number, and the others their places on the tree.
 */
import { sameId, sameLights } from '../shared/same-lights.js';

/** What stands before the driver of a string that is set aside. */
const ASIDE = 'overlaps ';
export const isAside = ({ driver }) => driver.startsWith(ASIDE);
const aside = entry => ({ ...entry, driver: ASIDE + entry.driver });
/** An entry as it is in the file, from one that the supervisor has. */
const asKept = entry => (isAside(entry) ? { ...entry, driver: entry.driver.slice(ASIDE.length) } : entry);
/** What the server is told about a string, from what the supervisor says about it. */
export const asTold = string => (isAside(string) ? { ...asKept(string), detail: 'overlaps' } : string);

/** Whether two strings would write over each other, as far as their driver knows. */
function isInTheWay(a, b, drivers) {
  const { occupies } = drivers.find(driver => driver.id === a.driver);
  return !!occupies && a.driver === b.driver && occupies(a).some(part => occupies(b).includes(part));
}
function wouldFight(a, b, drivers) {
  if (a.address && sameLights(a, b)) return true;
  // Two that are known to be different: one of the addresses is an old one, and it will be looked for.
  const isOneBox = sameId(a.id, b.id);
  if (a.id && b.id && !isOneBox) return false;
  try {
    return isInTheWay(a, isOneBox ? { ...b, address: a.address } : b, drivers);
  } catch (e) {
    return false;                        // settings that make no sense, or no driver: that is said by itself
  }
}
/** `trees`: the entries of each tree, [[entry]]. Returns the same for the supervisors, with those set aside that an
 * earlier one is in the way of. */
export function setAside(trees, drivers) {
  const played = [];
  const isFree = entry => !played.some(other => wouldFight(other, entry, drivers));
  return trees.map(entries => entries.map(entry => {
    if (!isFree(entry)) return aside(entry);
    played.push(entry);
    return entry;
  }));
}
