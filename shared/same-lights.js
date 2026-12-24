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
