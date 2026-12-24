/* Two strings that write to the same part of a controller would fight over it: two
 * processes, one set of LEDs. The setup refuses that (server/trees/setup.js). But the files may say
 * so all the same, from an older version or changed by hand. Then the later one is
 * set aside, `isAside`: it stays in the files as it is and keeps its number, so the others
 * keep their places on the tree, but nobody plays on it, and the page says why (`overlaps`).
 */
import { sameId, sameLights } from '../../shared/same-lights.js';

/** The parts of a controller that a string uses up, as its driver says. */
function partsOf(string, drivers) {
  try {
    return (drivers.find(driver => driver.id === string.driver)?.occupies?.(string) ?? []).map(String);
  } catch {
    return [];                           // settings that make no sense: that is said by itself
  }
}
/** Whether two strings would write over each other, as far as their driver knows. */
function isInTheWay(a, b, drivers) {
  if (a.driver !== b.driver) return false;
  const parts = partsOf(a, drivers);
  return partsOf(b, drivers).some(part => parts.includes(part));
}
/** For each of these strings the numbers of the others, from 0, that use a part of the same controller. */
export const overlapsAmong = (strings, drivers) => strings.map((one, i) => (
  strings.flatMap((other, k) => (k !== i && isInTheWay(one, other, drivers) ? [k] : []))
));

/** Whether two strings cannot be played at the same time: they are the same lights, or in each other's way. */
export function wouldFight(a, b, drivers) {
  if (a.address && sameLights(a, b)) return true;
  // Two that are known to be different: one of the addresses is an old one, and it will be looked for.
  const isOneBox = sameId(a.id, b.id);
  if (a.id && b.id && !isOneBox) return false;
  return isInTheWay(a, isOneBox ? { ...b, address: a.address } : b, drivers);
}
/** `trees`: the entries of each tree, [[entry]]. Returns the same for the supervisors, with those set aside that an
 * earlier one is in the way of. */
export function setAside(trees, drivers) {
  const played = [];
  const isFree = entry => !played.some(other => wouldFight(other, entry, drivers));
  return trees.map(entries => entries.map(entry => {
    if (!isFree(entry)) return { ...entry, isAside: true };
    played.push(entry);
    return entry;
  }));
}
