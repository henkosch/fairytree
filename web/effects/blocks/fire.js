import { lerp3, ramp } from '../lib/math.js';
import { noise, fbm3 } from '../lib/random.js';
import { REACH, ZTOP } from '../lib/tree.js';
import { colors, number, size, speed } from './settings.js';
import { breath, uneven } from './tools.js';

// Flames licking up through the tree. The colours go from the coolest to the
// hottest: deep where the fire ends, pale in its heart.
export default {
  id: 'fire', blend: 'add', strength: 0.9,
  settings: [colors('#960000', '#ff3200', '#ffa028'), speed(), size(), number('height', 0.2, 1.2, 0.05, 0.6)],
  paint(t, s, on) {
    const S = s.seed, T = uneven(t * s.speed ** 0.7, S), k = 0.28 / Math.hypot(s.size, 0.3 * s.speed), reach = s.height * ZTOP * (0.8 + 0.4 * noise(S + 1, 0.4 * T));
    // Many colours are mixed with their neighbours, or a tongue of flame would run through all of them in a blink.
    const mix = Math.max(0, s.colors.length - 3) / 5, last = s.colors.length - 1;
    const mixed = s.colors.map((c, j) => lerp3(c, lerp3(s.colors[Math.max(0, j - 1)], s.colors[Math.min(last, j + 1)], 0.5), mix));
    const stops = [[0, [0, 0, 0]], ...mixed.map((c, j, all) => [all.length === 1 ? 0.6 : 0.35 + 0.65 * j / (all.length - 1), c])];
    on.leds.forEach(([, , x, y, z], i) => {
      const turn = 0.2 * T + 0.04 * z, c = Math.cos(turn), d = Math.sin(turn);
      const n = fbm3(S, k * (c * x - d * y), k * (d * x + c * y), 0.55 * k * z - 0.75 * T);
      const heat = (1 - z / reach) * 0.85 + 1.7 * (n - 0.5) + 0.12 * (1 - Math.hypot(x, y) / REACH);
      if (heat > 0) on.add(i, ramp(stops, heat), breath(t * s.speed, S, on.first + i, 0.4), Math.min(1, heat / 0.35));
    });
  },
};
