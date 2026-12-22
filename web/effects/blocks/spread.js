/* Places for lights that stay where they are: some LEDs evenly all over the tree. */
import { dist2 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { allLeds, onNewTree } from '../lib/tree.js';

const places = new Map();                      // seed and number -> LEDs evenly all over the tree
onNewTree(() => places.clear());
/** So many of them, each new one far from those before it. The same for the same seed. */
export function spread(seed, count) {
  const key = seed + ':' + count;
  if (places.has(key)) return places.get(key);
  const r = Random(seed * 1013), away = allLeds.map(() => Infinity), list = [];
  let next = r.randrange(allLeds.length);
  while (list.length < count) {
    const last = allLeds[next];
    list.push(last);
    let most = -1;
    allLeds.forEach((L, i) => {
      away[i] = Math.min(away[i], dist2(L, last));
      const v = away[i] * r.uniform(0.7, 1);
      if (v > most) { most = v; next = i; }
    });
  }
  if (places.size > 50) places.clear();
  places.set(key, list);
  return list;
}
