/* Places for lights that stay where they are: some LEDs evenly all over the tree. */
import { Random, allLeds } from '../helpers.js';
import { keep } from '../lib/keep.js';
import { scattered } from '../lib/scatter.js';

/** So many of them, each new one far from those before it. Always the same ones for the same seed. */
export const spread = (seed, count) => keep(allLeds, `spread ${seed} ${count}`, () => {
  const chance = Random(seed * 1013), first = chance.randrange(allLeds.length);
  return scattered(allLeds, count, first, away2 => away2 * chance.uniform(0.7, 1)).map(led => allLeds[led]);
});
