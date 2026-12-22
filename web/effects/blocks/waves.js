import { TAU, dist3, dot3, tilted, turnBy } from '../lib/math.js';
import { Random, noise3 } from '../lib/random.js';
import { REACH, ZTOP, onSurface } from '../lib/tree.js';
import { amount, colors, direction, number, speed } from './settings.js';
import { breath, lighter, often, pick, recent, rise, soft } from './tools.js';

// Now and then a wave with a bright front runs over the tree, and the light
// behind it stays a while. As a mask it uncovers the layers below: they flare
// up as it passes and sink back.
const PACE = 6.5;
/** Tells how far an LED is from where a wave starts, in LED spacings. */
function course(way, r) {
  const a = r.uniform(0, TAU), z = ZTOP * (1 - Math.sqrt(r.uniform(0.05, 0.9)));
  if (way === 'up') return L => L[4] + 2;
  if (way === 'down') return L => ZTOP + 2 - L[4];
  if (way === 'point') { const P = onSurface(a, z); return L => dist3(L, P); }
  if (way === 'around') return L => Math.abs(turnBy(L[1], a)) * Math.max(Math.hypot(L[2], L[3]), 2) + 0.4 * Math.abs(L[4] - z);
  const { n } = tilted(Math.acos(r.uniform(-1, 1)), a), extent = Math.hypot(n[0], n[1]) * REACH + Math.abs(n[2]) * ZTOP / 2 + 2;
  return ([, , x, y, h]) => dot3([x, y, h - ZTOP / 2], n) + extent;
}
export default {
  id: 'waves', blend: 'add', strength: 0.9,
  settings: [colors('#00c8b4', '#5a50ff'), speed(), amount(), number('linger', 0.3, 4, 0.1, 1.5), number('front', 0, 1, 0.05, 0.6),
    direction('point', 'around', 'any', 'up', 'down')],
  paint(t, s, on) {
    const T = t * s.speed, every = Math.max(4 * (0.6 + 0.27 * s.linger) / often(s.amount), 0.9 * s.speed), w = soft(1.1, PACE * s.speed), lasts = 5 + 3 * s.linger, length = PACE * Math.max(s.linger, 0.4 * s.speed);
    // The front is a little uneven.
    const uneven = on.leds.map(([, , x, y, z]) => 2.4 * noise3(s.seed + 3, 0.25 * x, 0.25 * y, 0.25 * z) - 1.2);
    recent(T, every, lasts, k => {
      const r = Random(s.seed * 1013 + k), age = T - (k + 0.8 * r.random()) * every;
      if (age < 0 || age > lasts) return;
      const away = course(s.direction, r), tint = pick(s.colors, k), bright = lighter(tint, 0.35);
      const power = r.uniform(0.7, 1) * rise(age, 0, 0.35 * s.speed) * Math.exp(-age / (2.5 + s.linger)) * Math.min(1, (lasts - age) / 1.5);
      on.leds.forEach((L, i) => {
        const e = away(L) + uneven[i] - PACE * age;                     // > 0: not reached yet
        if (e > 3.2 * w) return;
        const behind = Math.exp(Math.min(0, e) / length) / (1 + Math.exp(2 * e / w));
        on.add(i, bright, power * s.front * Math.exp(-0.5 * (e / w) ** 2));
        on.add(i, tint, 0.8 * power * behind * breath(T, s.seed, on.first + i));
      });
    });
  },
};
