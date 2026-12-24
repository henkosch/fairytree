/* A copy of what goes through the door of the player, with nothing in it but what a network
 * could carry as JSON: texts, numbers, yes and no, lists, and objects made of these. The rest is
 * left out, a function for example, or something that contains itself. That is no mistake here:
 * drivers that somebody wrote may answer anything, and one of them must not keep the others
 * from being heard.
 */
export function plain(value, around = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'object' || around.includes(value)) return undefined;
  const inside = one => plain(one, [...around, value]);
  if (Array.isArray(value)) return value.map(one => inside(one) ?? null);
  const kept = Object.entries(value).map(([key, one]) => [key, inside(one)]).filter(([, one]) => one !== undefined);
  return Object.fromEntries(kept);
}
