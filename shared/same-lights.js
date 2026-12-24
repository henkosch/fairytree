/* Whether two entries of strings.json mean the same lights. Whoever keeps them asks that,
 * and whoever plays on them. */

/** Whether two ids mean the same lights. Whoever typed one may have used other capitals. */
export function sameId(a, b) {
  const [x, y] = [a, b].map(id => String(id ?? '').toLowerCase());
  return !!x && x === y;
}

/** Which lights an entry means, by where they are. One controller may have several strings at the same address:
 * then `universe` or `first` tells them apart. */
export const placeOf = ({ driver, address, universe, first }) => [driver, address, universe, first].join(' ');

/** Whether two entries mean the same lights. An id says it best: addresses change. Simulated ones have neither. */
export function sameLights(a, b) {
  if (!a.id || !b.id) return placeOf(a) === placeOf(b);
  return sameId(a.id, b.id) && placeOf({ ...a, address: b.address }) === placeOf(b);
}

/** Simulated strings are nobody's: they may be on every tree. */
export const isReal = ({ driver }) => driver !== 'simulated';

/** The strings of a tree, now that more is known of the lights of one of them: { was, id, address }. The entry `was` like
 * this, and where or who they are is something else now. If it is not among them any more, nothing changes. */
export function withFound(strings, { was, id, address }) {
  const isMeant = one => placeOf(one) === placeOf(was) && (one.id ?? null) === (was.id ?? null);
  return strings.map(one => (isMeant(one) ? { ...one, id, address } : one));
}
