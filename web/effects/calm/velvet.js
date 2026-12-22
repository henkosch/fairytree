import { TAU } from '../lib/math.js';
import { onSecond } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { alive } from '../lib/time.js';

// A burgundy ribbon and a gold one wind slowly up the tree.
const VELVET = { climb_s: 14, turns: 1.8, burgundy: [200, 0, 18], gold: [255, 125, 14], shade: [4, 0, 1], seed: 822 };
function velvet(t, p) {
  return paintBy(p, (h, a, L, id) => {
    const at = a - TAU * (p.turns * h - t / p.climb_s), px = p.shade.slice(), live = alive(t, p, id);
    addTo(px, p.burgundy, Math.exp(4 * (Math.cos(at) - 1)) * live);
    addTo(px, p.gold, Math.exp(9 * (Math.cos(at + Math.PI) - 1)) * live);
    addTo(px, [255, 205, 120], 0.5 * Math.exp(40 * (Math.cos(at + Math.PI) - 1)) * live);
    return px;
  });
}

export default {
  id: 'velvet',
  mood: 'calm',
  defaults: VELVET,
  colors: velvet,
  second: onSecond,
};
