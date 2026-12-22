import { TAU, mod } from '../lib/math.js';
import { noise } from '../lib/random.js';
import { ZTOP } from '../lib/tree.js';
import { colors, direction, number, speed } from './settings.js';
import { breath, soft, turnOf, uneven } from './tools.js';

// Ribbons wound round the tree. They turn slowly, wind a little tighter and
// looser, and a sheen runs along the silk.
export default {
  id: 'ribbon', blend: 'add', strength: 0.9,
  settings: [colors('#aa0a28', '#ffa01e'), speed(), number('count', 1, 4, 1, 2), number('turns', 0.5, 5, 0.5, 2), number('width', 0.15, 0.8, 0.05, 0.4),
    direction('up', 'down', 'sway')],
  paint(t, s, on) {
    const S = s.seed, T = uneven(t * s.speed, S), n = s.count, turns = s.turns * (1 + 0.16 * Math.sin(0.21 * T + S));
    const moved = { up: 0.09 * T, down: -0.09 * T, sway: 0.6 * noise(S + 1, 0.12 * T) + 0.08 * Math.sin(0.6 * T) }[s.direction];
    // The unit is the way from one ribbon to the next, and they turn at most about 0.27 n of
    // them a second. Not narrower than about a bulb, or they would come and go between them.
    const w = Math.max(soft(0.36 * s.width, 0.27 * n * s.speed), 0.55 * n * s.turns / ZTOP), end = Math.exp(-0.5 * (1.5 / w) ** 2);
    on.leds.forEach((L, i) => {
      const h = L.z / ZTOP, at = n * (turns * h - L.angle / TAU - moved), near = Math.round(at);
      for (let k = near - 1; k <= near + 1; k++) {
        const own = mod(k, n), body = Math.exp(-0.5 * ((at - k) / w) ** 2) - end;
        if (body <= 0) continue;
        const sheen = noise(S * 47 + own, 5 * h - 0.8 * T) ** 2, life = breath(t * s.speed, S, on.first + i, 0.35);
        on.add(i, turnOf(s.colors, own, n, T), body * (0.35 + 1.1 * sheen) * life, body);
      }
    });
  },
};
