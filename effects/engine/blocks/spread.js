/* Places for lights that stay where they are: some LEDs evenly all over the tree. */
import { Random, allLeds, distance, keep } from '../../helpers.js';

/** So many of them, each new one far from those before it. Always the same ones for the same seed. */
export const spread = (seed, count) => keep(allLeds, `spread ${seed} ${count}`, () => {
  const chance = Random(seed * 1013), chosen = [chance.choice(allLeds)];
  const nearest = allLeds.map(() => Infinity);               // how far each LED is from the nearest one chosen
  while (chosen.length < count) {
    let best = null, farthest = -1;
    allLeds.forEach((led, index) => {
      nearest[index] = Math.min(nearest[index], distance(led, chosen.at(-1)) ** 2);
      // A little wrong, by chance, or they would lie too evenly.
      const away = nearest[index] * chance.uniform(0.7, 1);
      if (away > farthest) [best, farthest] = [led, away];
    });
    chosen.push(best);
  }
  return chosen;
});
