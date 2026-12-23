/* Places for lights that stay where they are: some LEDs evenly all over the tree. */
import { Random, allLeds, onNewTree } from '../helpers.js';
import { squareDistance } from '../lib/math.js';

const spreads = new Map();
onNewTree(() => spreads.clear());
/** So many of them, each new one far from those before it. Always the same ones for the same seed. */
export function spread(seed, count) {
  const key = `${seed}:${count}`;
  if (!spreads.has(key)) {
    if (spreads.size > 50) spreads.clear();
    spreads.set(key, scattered(seed, count));
  }
  return spreads.get(key);
}
function scattered(seed, count) {
  const chance = Random(seed * 1013), away = allLeds.map(() => Infinity), chosen = [];
  let next = chance.randrange(allLeds.length);
  while (chosen.length < count) {
    const last = allLeds[next];
    chosen.push(last);
    let farthest = -1;
    allLeds.forEach((led, index) => {
      away[index] = Math.min(away[index], squareDistance(led, last));      // from the nearest of those chosen
      const far = away[index] * chance.uniform(0.7, 1);                    // not exactly, or they would lie too evenly
      if (far > farthest) {
        farthest = far;
        next = index;
      }
    });
  }
  return chosen;
}
