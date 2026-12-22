import { TAU, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random, h01, noise, noise3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, REACH, bulbId } from '../lib/tree.js';
import { settle } from '../lib/light.js';

// A forest canopy in the sun: leaves of many greens turn in the breeze,
// sunlight flickers through the moving gaps, and now and then a gust
// sweeps across, flipping the leaves to their pale undersides.
const CANOPY = { wind: 0.6, gust_s: 9, leaf_1: [0, 50, 3], leaf_2: [25, 125, 0], leaf_3: [95, 150, 0], sun: [255, 185, 60], under: [80, 120, 60], seed: 71 };
function canopy(t, p) {
  const G = geo(p), k = Math.floor(t / p.gust_s), r = Random(p.seed * 3 + k);
  const dir = r.uniform(0, TAU), age = t - k * p.gust_s - r.uniform(0, 3);
  return settle(G.map(([, , x, y, z], i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5;
    const along = x * Math.cos(dir) + y * Math.sin(dir);
    const gust = age > 0 ? Math.exp(-0.5 * ((6 * age - REACH - along) / 3) ** 2) : 0;
    const turn = noise(s, (0.4 + 0.5 * h01(s + 1)) * t * (1 + 2 * gust));
    const leaf = turn < 0.5 ? lerp3(p.leaf_1, p.leaf_2, 2 * turn) : lerp3(p.leaf_2, p.leaf_3, 2 * turn - 1);
    const drift = p.wind * t;
    const gap = noise3(p.seed, 0.28 * x + 0.8 * drift, 0.28 * y + 0.3 * Math.sin(0.7 * t), 0.2 * z + 0.15 * Math.sin(0.9 * t + 0.1 * z));
    const sun = smooth(clamp((gap - 0.6) / 0.12, 0, 1)) * (0.6 + 0.4 * turn) * (0.55 + 0.45 * z / ZTOP);
    const flip = gust * smooth(clamp((noise(s + 2, 3 * t) - 0.55) / 0.2, 0, 1));
    return [0, 1, 2].map(c => leaf[c] * (0.06 + 0.5 * turn ** 3) + p.sun[c] * sun + p.under[c] * flip);
  }));
}

export default {
  id: 'canopy',
  defaults: CANOPY,
  colors: canopy,
  second: onSecond,
};
