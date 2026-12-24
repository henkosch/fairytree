/* A copy of what goes through the door of the player, with nothing in it but what a network
 * could carry as JSON: texts, numbers, yes and no, lists, and objects made of these. The rest is
 * left out, a function for example, or something that contains itself. That is no mistake here:
 * drivers that somebody wrote may answer anything, and one of them must not keep the others
 * from being heard.
 */
export function plainCopy(value, around = []) {
  if (!isCarried(value, around)) return;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'object' || value === null) return value;
  const here = [...around, value], inside = one => plainCopy(one, here);
  if (Array.isArray(value)) return value.map(one => inside(one) ?? null);
  const kept = Object.entries(value).filter(([, one]) => isCarried(one, here));
  return Object.fromEntries(kept.map(([key, one]) => [key, inside(one)]));
}
const CARRIED = ['string', 'number', 'boolean', 'object'];
/** Whether it goes through at all. `around` is what it is inside of. */
const isCarried = (value, around) => CARRIED.includes(typeof value) && !around.includes(value);
