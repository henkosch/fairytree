import { clamp } from '../lib/math.js';
import { noise, noise3, fbm3 } from '../lib/random.js';
import { colors, number, size, speed } from './settings.js';
import { between, breath, rise, uneven } from './tools.js';

// Clouds of colour that wander slowly and slide into one another. Bright
// everywhere it would flatten the picture, so by default it has dark places.
export default {
  id: 'background', blend: 'add', strength: 0.35,
  settings: [colors('#0a2a8c', '#006e78', '#3c1496'), speed(), size(), number('contrast', 0, 1, 0.05, 0.8)],
  paint(t, s, on) {
    const T = uneven(t * s.speed, s.seed), k = 0.2 / Math.hypot(s.size, 0.3 * s.speed), S = s.seed;
    const turn = 3 * noise(S + 1, 0.06 * T), c = Math.cos(turn), d = Math.sin(turn), side = 4 * noise(S + 2, 0.07 * T);
    on.leds.forEach(([, , x, y, z], i) => {
      const X = k * (c * x + d * y) + side, Y = k * (c * y - d * x), Z = 0.85 * k * z;
      const level = rise(fbm3(S, X, Y, Z - 0.2 * T), 0.36, 0.62);
      const tint = between(s.colors, s.colors.length * 1.6 * noise3(S + 5, 0.7 * X, 0.7 * Y, 0.7 * Z + 0.05 * T) + 0.04 * T);
      on.add(i, tint, clamp(1 - s.contrast * (1 - level), 0, 1) * breath(t * s.speed, S, on.first + i, 0.7 - 0.3 * s.contrast));
    });
  },
};
