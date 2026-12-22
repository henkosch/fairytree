import { TAU } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { ZTOP, onSurface } from '../lib/tree.js';
import { amount, colors, number, speed } from './settings.js';
import { often, pick, recent, rise, soft } from './tools.js';

// A clear night: some bulbs are stars, most of them faint and a few bright,
// all twinkling, and now and then one falls and leaves a trail.
const FLIGHT = 1, FADE = 0.9, GRAINS = 34;
export default {
  id: 'stars', blend: 'add', strength: 0.9,
  settings: [colors('#d7e1ff', '#ffbe78', '#8caaff'), speed(), amount(0.45), number('falling', 0, 1, 0.05, 0.4)],
  paint(t, s, on) {
    const S = s.seed * 1000, T = t * s.speed, much = Math.max(s.amount, 0.05);
    on.leds.forEach((_, i) => {
      const id = S + (on.first + i) * 5, lot = (h01(id) - 1 + much) / much;
      if (lot <= 0) return;
      const twinkle = 0.25 + 0.75 * rise(noise(id + 2, 1.7 * t * s.speed ** 0.6), 0.1, 0.8), slow = 0.6 + 0.4 * noise(id + 3, 0.3 * T);
      on.add(i, pick(s.colors, Math.floor(h01(id + 1) ** 1.5 * s.colors.length)), (0.12 + 0.88 * lot ** 2.5) * twinkle * slow);
    });
    if (!s.falling) return;
    const every = 5 / often(s.falling);
    recent(T, every, (FLIGHT + FADE) * s.speed, k => {
      const r = Random(S + 19 * k), since = (T - (k + 0.8 * r.random()) * every) / s.speed;         // it falls in its own time
      if (since < 0 || since > FLIGHT + FADE) return;
      const a = r.uniform(0, TAU), z = ZTOP * r.uniform(0.65, 0.97), way = r.random() < 0.5 ? -1.5 : 1.5, deep = r.uniform(8, 13), tint = pick(s.colors, k);
      // The grains of its trail stay where it flew.
      for (let g = 0; g <= GRAINS; g++) {
        const u = g / GRAINS, age = since - u * FLIGHT;
        if (age > 0) on.ball(onSurface(a + way * u, z - deep * u), soft(0.65, 8), tint, 0.55 * rise(age, 0, 0.09) * Math.exp(-age / 0.28) * Math.min(1, (FLIGHT + FADE - since) / 0.3));
      }
    });
  },
};
