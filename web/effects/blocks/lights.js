import { TAU, lerp3, mod } from '../lib/math.js';
import { h01, noise } from '../lib/random.js';
import { ZTOP, onSurface } from '../lib/tree.js';
import { colors, direction, number, size, speed } from './settings.js';
import { lighter, rise, soft, turnOf, uneven } from './tools.js';

// Lights wandering over the tree, or climbing round it, each dropping a trail
// of glitter. The grains stay where they were dropped, twinkle and fade there;
// a tail moving along with its light would pass the bulbs like beads.
// All layers of lights together have so many grains, or a recipe full of them would be too slow.
const LAP_S = 14, GRAIN_S = 0.075, MOST_GRAINS = 220;
/** Where light k is at T, and how bright: it fades in and out at the ends of its way. */
function place(s, k, T) {
  const S = s.seed * 100 + k, lot = h01(S * 7), back = k % 2 ? -1 : 1;
  if (s.direction === 'wander') {
    const z = ZTOP * (0.04 + 0.9 * noise(S, 0.17 * T + 50 * lot));
    return [onSurface(TAU * lot + 0.35 * back * T + 4 * noise(S + 50, 0.13 * T), z, 0.2), 1];
  }
  const laps = T / LAP_S * (0.8 + 0.4 * lot) + (k + 0.6 * lot) / s.count, lap = mod(laps, 1);
  if (s.direction === 'around') return [onSurface(TAU * 2 * laps * back, ZTOP * (0.08 + 0.78 * mod(0.618 * k + lot, 1) + 0.07 * Math.sin(0.7 * T + 9 * lot))), 1];
  const h = s.direction === 'up' ? lap : 1 - lap;
  return [onSurface(TAU * (3.5 * h + lot), ZTOP * h + 0.6 * Math.sin(1.3 * T + 9 * lot), 0.2), rise(lap, 0, 0.05) * rise(1 - lap, 0, 0.05)];
}
export default {
  id: 'lights', blend: 'cover', strength: 1,
  settings: [colors('#ffa01e', '#ff288c'), speed(), size(), number('count', 1, 12, 1, 3), number('tail', 0, 4, 0.1, 2), direction('wander', 'up', 'down', 'around')],
  paint(t, s, on) {
    const T = t * s.speed, pace = (s.direction === 'wander' ? 6 : 10) * s.speed;          // about how fast they go, in LED spacings a second
    const sparse = Math.max(1, s.size ** 0.7), grain = Math.max(GRAIN_S * sparse, s.count * s.tail * s.alike / MOST_GRAINS);      // large grains need not be so close
    for (let k = 0; k < s.count; k++) {
      const tint = turnOf(s.colors, k, s.count, T), later = turnOf(s.colors, k + 1, s.count, T), where = at => place(s, k, uneven(at, s.seed * 10 + k));   // each at a pace of its own
      for (let g = Math.ceil((T - s.tail) / grain); g * grain < T; g++) {
        const age = T - g * grain, u = age / Math.max(s.tail, 0.01), [P, power] = where(g * grain);
        const twinkle = noise(s.seed + mod(g, 1000) + 1000 * k, 3.5 * t);
        on.ball(P, soft(0.75 * s.size ** 0.7, 0.6 * pace), lerp3(tint, later, u), 0.55 * grain / GRAIN_S * power * rise(age, 0, 0.1 * s.speed) * (1 - u) ** 2 * twinkle);
      }
      const [P, power] = where(T);
      on.ball(P, soft(0.85 * s.size, pace), lighter(tint, 0.25), 1.15 * power);
    }
  },
};
