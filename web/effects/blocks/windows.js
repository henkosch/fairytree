import { h01, noise } from '../lib/random.js';
import { allLeds } from '../lib/tree.js';
import { colors, number, size, speed } from './settings.js';
import { spread } from './spread.js';
import { rise, turnOf } from './tools.js';

// Lights that stay where they are: lit windows, a single lamp. Each has a life
// of its own, and may go dark for a while.
export default {
  id: 'windows', blend: 'cover', strength: 1,
  settings: [colors('#ff6e14', '#ff960f'), speed(), size(), number('count', 1, 30, 1, 9), number('flicker', 0, 1, 0.05, 0.6), number('asleep', 0, 0.9, 0.05, 0.3)],
  paint(t, s, on) {
    // On a few LEDs fewer of them, or it would be all windows.
    const count = Math.max(1, Math.min(s.count, Math.round(allLeds.length / 6))), at = spread(s.seed, count), T = t * s.speed;
    for (let k = 0; k < count; k++) {
      const own = s.seed * 1000 + 37 * k, round = 16 + 18 * h01(own + 1), turn = (T / round + h01(own + 2)) % 1, awake = 1 - s.asleep;
      const lit = s.asleep ? rise(turn * round, 0, 0.7 * s.speed) * (1 - rise(turn * round, awake * round - 1.2 * s.speed, awake * round)) : 1;
      if (lit <= 0) continue;
      const level = lit * (1 - 0.95 * s.flicker * (0.6 * noise(own + 5, 1.3 * t) + 0.4 * noise(own + 6, 3 * t))), tint = turnOf(s.colors, k, count, T), P = at[k].slice(2);
      on.ball(P, 0.85 * s.size, tint, 1.1 * level);
      on.ball(P, 2 * s.size, tint, 0.14 * level);
    }
  },
};
