import { blink, chanceOf, fbm3, rise } from '../helpers.js';
import { often } from './tools.js';
import { pick } from '../lib/colour.js';
import { amount, colors, number, speed } from './settings.js';

// Sharp little glints, here and there and never in step; gathered, they come
// in drifting clouds of dust.
export default {
  id: 'sparkle', blend: 'add', strength: 1,
  settings: [colors('#ffdca5'), speed(), amount(), number('gather', 0, 1, 0.05, 0.3)],
  paint(t, s, on) {
    const T = t * s.speed, slot = 2.4, chance = Math.min(0.7, 0.22 * often(s.amount));
    // However fast they come, one glint takes several frames, or it would only tremble.
    const up = 0.11 * s.speed, down = Math.max(0.28, 0.26 * s.speed);
    on.leds.forEach(({ x, y, z }, i) => {
      const id = s.seed * 1000 + (on.first + i) * 5, at = T / slot + chanceOf(id + 7);
      let v = 0;
      for (let k = Math.floor(at) - 1; k <= at; k++) {
        if (chanceOf(id * 31 + k) > chance) continue;
        const age = (at - k - 0.8 * chanceOf(id * 37 + k)) * slot, loud = 0.4 + 0.6 * chanceOf(id * 43 + k);
        v += loud * blink(age, up, down);
        if (chanceOf(id * 41 + k) < 0.3) v += 0.6 * loud * blink(age - up - 1.6 * down, up, down);
      }
      if (v < 0.004) return;
      const cloud = s.gather && rise(fbm3(s.seed, 0.24 * x + 0.3 * Math.sin(0.3 * T), 0.24 * y, 0.18 * z + 0.22 * T), 0.5, 0.62);
      on.add(i, pick(s.colors, Math.floor(chanceOf(id + 3) * s.colors.length)), v * (1 - s.gather * (1 - cloud)) * (1 + 0.4 * s.gather));
    });
  },
};
