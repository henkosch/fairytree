import { TAU, clamp, smooth, dist3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface } from '../lib/tree.js';
import { blank, settle, BRIGHTS } from '../lib/light.js';

// Coloured discs of light open on the tree, a bright rim spreading out,
// and fade as new ones keep opening; where they overlap the colours mix.
const RINGS = { every_s: 0.45, life_s: 3.2, grow_leds: 7, rim_leds: 0.9, fill: 0.35, seed: 31 };
function rings(t, p) {
  const G = geo(p), out = blank([0, 0, 0]);
  for (let k = Math.floor((t - p.life_s) / p.every_s) - 1; k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 13 + k), born = k * p.every_s + r.uniform(0, 0.8 * p.every_s), age = t - born;
    if (age < 0 || age > p.life_s) continue;
    // More of them low down, where the tree is wide.
    const C = onSurface(r.uniform(0, TAU), ZTOP * (1 - Math.sqrt(r.uniform(0.01, 0.95)))), tint = r.choice(BRIGHTS);
    const u = age / p.life_s, R = p.grow_leds * r.uniform(0.6, 1.3) * (1 - (1 - u) ** 2.5);
    const fade = (1 - u) ** 1.5 * smooth(clamp(age / 0.15, 0, 1));
    G.forEach((L, i) => {
      const d = dist3(L, C);
      if (d > R + 3) return;
      const v = fade * (Math.exp(-0.5 * ((d - R) / p.rim_leds) ** 2) + (d < R ? p.fill * (0.4 + 0.6 * d / R) : 0));
      for (let c = 0; c < 3; c++) out[i][c] += tint[c] * v;
    });
  }
  return settle(out);
}

export default {
  id: 'rings',
  defaults: RINGS,
  colors: rings,
  second: onSecond,
};
