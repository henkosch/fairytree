import { TAU, clamp, smooth, ramp } from '../lib/math.js';
import { noise } from '../lib/random.js';
import { onSecond } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { alive } from '../lib/time.js';

// Winter dusk: the glowing horizon sinks and climbs again, stars above it.
const DUSK = { tide_s: 17, seed: 833 };
const DUSK_SKY = [[0, [45, 0, 6]], [0.3, [170, 18, 8]], [0.46, [255, 100, 18]], [0.55, [255, 50, 70]], [0.72, [85, 12, 130]], [1, [6, 10, 70]]];
function dusk(t, p) {
  const horizon = 0.46 - 0.34 * Math.cos(TAU * t / p.tide_s);
  return paintBy(p, (h, a, L, id) => {
    const d = h - horizon - 0.1 * Math.sin(2 * a + 1.1 * t), px = ramp(DUSK_SKY, clamp(0.5 + d / 1.1, 0, 1)).slice();
    const live = alive(t, p, id) * (0.22 + 1.0 * Math.exp(-((d / 0.17) ** 2)));
    for (let c = 0; c < 3; c++) px[c] *= live;
    const star = smooth(clamp((d - 0.15) / 0.2, 0, 1)) * smooth(clamp((noise(p.seed + 7 * id, t * 0.8) - 0.75) / 0.25, 0, 1));
    addTo(px, [200, 210, 255], 0.7 * star);
    return px;
  });
}

export default {
  id: 'dusk',
  mood: 'calm',
  defaults: DUSK,
  colors: dusk,
  second: onSecond,
};
