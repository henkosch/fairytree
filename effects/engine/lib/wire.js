/* Patterns along the wire: the first effects are of this kind, from before the
 * tree was measured. People see the tree and not the wire, so a new one should not be.
 */
import { keep } from './keep.js';
import { distance } from '../../../shared/math/math.js';
import { placesOf } from './tree.js';

/** For each LED of the string how far along the wire it is, in LED spacings: 0, 1, 2 ..., a little less where they
 * are packed closer than on the standard tree. */
export const wireOf = settings => {
  const leds = placesOf(settings);
  return keep(leds, 'the helper wireOf', () => {
    const all = leds.slice(1).reduce((sum, led, i) => sum + distance(led, leds[i]), 0);
    const step = Math.min(1, all / Math.max(1, leds.length - 1) || 1);
    return leds.map((_, index) => index * step);
  });
};
