import { lerp3 } from '../lib/math.js';
import { noise } from '../lib/random.js';
import { heightOf } from '../lib/tree.js';
import { colors, number, size, speed } from './settings.js';
import { lighter, pick } from './tools.js';

// Northern lights: curtains fold round the tree, rays hang straight down in
// them. The first colour burns low, the second high up, a third at the top.
export default {
  id: 'curtains', blend: 'add', strength: 0.9,
  settings: [{ ...colors('#00be69', '#8c00aa'), max: 3 }, speed(), size(), number('rays', 0, 1, 0.05, 0.6)],
  paint(t, s, on) {
    const S = s.seed, T = t * s.speed + 40 * S, times = f => Math.max(1, Math.round(f / s.size)), folds = times(4), veils = times(5), rays = times(13);
    const [low, high] = [pick(s.colors, 0), pick(s.colors, 1)], top = s.colors[2] || high;
    on.leds.forEach((L, i) => {
      const a = L.angle, h = heightOf(L);
      const bend = 0.8 * Math.sin(3 * a + 0.55 * T + 1.5 * h) + 0.42 * Math.cos(7 * a - 0.7 * T - h);
      const curtain = (0.5 + 0.5 * Math.cos(folds * a - 0.8 * T + bend)) ** 3 * (0.35 + 0.65 * Math.exp(-(((h - 0.4) / 0.3) ** 2)));
      const veil = (0.5 + 0.5 * Math.sin(veils * a + 0.6 * T - 0.7 * bend)) ** 4 * (0.3 + 0.7 * h);
      const ray = s.rays * (0.5 + 0.5 * Math.cos(rays * a + 1.4 * T + 2 * bend)) ** 6 * (0.6 + 0.8 * noise(S * 1000 + on.first + i, 2.5 * T));
      on.add(i, low, 0.75 * curtain);
      on.add(i, lerp3(high, top, h), 0.8 * veil);
      on.add(i, lighter(low, 0.5), 0.8 * ray * curtain);
    });
  },
};
