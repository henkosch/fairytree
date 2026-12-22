import { TAU, clamp, mod } from '../lib/math.js';
import { h01, noise, noise3 } from '../lib/random.js';
import { ZTOP } from '../lib/tree.js';
import { colors, direction, number, speed } from './settings.js';
import { breath, pick, soft, uneven } from './tools.js';

// Bands of light with wavy edges, unequal and each with a life of its own.
// Swaying, they roll up a while and then back: one way for ever gets boring.
export default {
  id: 'bands', blend: 'add', strength: 0.9,
  settings: [colors('#b4000f', '#ff8c14'), speed(), number('count', 1, 8, 1, 3), number('width', 0.15, 0.8, 0.05, 0.4), number('waviness', 0, 1, 0.05, 0.5),
    direction('sway', 'up', 'down', 'clockwise', 'anticlockwise')],
  paint(t, s, on) {
    const S = s.seed, T = uneven(t * s.speed, S), n = s.count, round = s.direction.endsWith('clockwise');
    const moved = { sway: n * 1.1 * noise(S + 1, 0.16 * T) + 0.3 * Math.sin(0.5 * T), up: 0.11 * n * T, down: -0.11 * n * T, clockwise: -0.08 * n * T, anticlockwise: 0.08 * n * T }[s.direction];
    // Here the unit is a band, and they move at most about 0.2 n of them a second.
    const w = soft(0.42 * s.width, 0.2 * n * s.speed), end = Math.exp(-0.5 * (1.3 / w) ** 2);
    on.leds.forEach(([, a, x, y, z], i) => {
      const bend = s.waviness * (1.6 * noise3(S + 2, 0.17 * x, 0.17 * y, 0.17 * z + 0.12 * T) - 0.8);
      const at = (round ? a / TAU : z / ZTOP) * n - moved + bend, near = Math.round(at);
      for (let k = near - 1; k <= near + 1; k++) {
        const own = round ? mod(k, n) : k;                  // round the tree the first is the last one's neighbour
        const off = at - k - 0.3 * (h01(S * 31 + own) - 0.5);
        // `end` is taken off, so a band is gone where the next one takes its place.
        const v = (Math.exp(-0.5 * (off / w) ** 2) - end) * (0.45 + 0.55 * noise(S * 47 + own, 0.5 * T));
        if (v > 0) on.add(i, pick(s.colors, own), clamp(v, 0, 1) * breath(t * s.speed, S, on.first + i, 0.35));
      }
    });
  },
};
