import { TAU, dist3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, onSurface } from '../lib/tree.js';
import { amount, colors, number, size, speed } from './settings.js';
import { breath, often, pick, recent, rise, soft } from './tools.js';

// Rings of light open from points of the tree, like drops falling on water,
// slow down as they grow, and fade.
const LIFE = 3.4;
export default {
  id: 'rings', blend: 'add', strength: 0.9,
  settings: [colors('#1478ff', '#a03cff', '#00d2a0'), speed(), size(), amount(), number('rims', 1, 3, 1, 1), number('fill', 0, 1, 0.05, 0.3)],
  paint(t, s, on) {
    const T = t * s.speed, every = Math.max(0.9 * s.size ** 1.3 / often(s.amount), 0.2 * (1 + s.size) * s.speed);          // the larger, the fewer
    recent(T, every, LIFE, k => {
      const r = Random(s.seed * 1013 + k), age = T - (k + 0.9 * r.random()) * every;
      if (age < 0 || age > LIFE) return;
      // More of them low down, where the tree is wide.
      const C = onSurface(r.uniform(0, TAU), ZTOP * (1 - Math.sqrt(r.uniform(0.01, 0.95)))), tint = pick(s.colors, r.randrange(s.colors.length));
      const u = age / LIFE, full = 8 * s.size * r.uniform(0.6, 1.3), R = full * (1 - (1 - u) ** 2.5);
      const w = soft(0.9 * s.size ** 0.4, 2.5 * full * (1 - u) ** 1.5 / LIFE * s.speed), gap = 2.6 * w;
      const power = (1 - u) ** 1.5 * rise(age, 0, 0.2 * s.speed);
      on.shelf.between(C[2] - R - 3 * w, C[2] + R + 3 * w, (i, L) => {
        const d = dist3(L, C);
        let v = s.fill * (0.4 + 0.6 * d / Math.max(R, 1)) * (1 - rise(d, R - w, R + w)) - 0.012;
        for (let j = 0; j < s.rims; j++) v += 0.6 ** j * rise(R - j * gap, -w, w) * Math.exp(-0.5 * ((d - R + j * gap) / w) ** 2);
        if (v > 0) on.add(i, tint, v * power * breath(T, s.seed, on.first + i, 0.35));
      });
    });
  },
};
