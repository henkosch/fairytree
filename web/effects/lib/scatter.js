/* Places far from each other. */
import { squareDistance } from './math.js';

/** The numbers of `count` LEDs all over the tree: after the `first` always the farthest from all
 * chosen before. blurred(away2) makes the square of a distance a little wrong, by chance, or they
 * would lie too evenly. */
export function scattered(places, count, first, blurred) {
  const chosen = [first], nearest = places.map(() => Infinity);            // the square of the way to a chosen one
  while (chosen.length < count) {
    const last = places[chosen.at(-1)];
    let best = first, farthest = -1;
    places.forEach((place, index) => {
      nearest[index] = Math.min(nearest[index], squareDistance(place, last));
      const away2 = blurred(nearest[index]);
      if (away2 <= farthest) return;
      farthest = away2;
      best = index;
    });
    chosen.push(best);
  }
  return chosen;
}
