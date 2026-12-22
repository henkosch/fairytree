import { TAU, clamp, smooth, tilted, dot3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, geo, onSecond, REACH } from '../lib/tree.js';
import { blank, settle, BRIGHTS } from '../lib/light.js';

// Blades of light: the planes of the space test, but never a dark moment.
// A new coloured plane sets off every second or so from any direction, and
// leaves a fading glow behind it.
const BLADES = { every_s: 1.6, cross_s: 4.5, width_leds: 1.3, trail_leds: 5, trail: 0.35, seed: 8 };
function blades(t, p) {
  const G = geo(p), out = blank([0, 0, 0]), C = [0, 0, ZTOP / 2];
  for (let k = Math.floor((t - p.cross_s) / p.every_s) - 1; k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 17 + k), age = t - k * p.every_s;
    if (age < 0 || age > p.cross_s + 1.5) continue;
    // A third of them level, rising or falling; the rest upright or leaning.
    const tilt = r.random() < 0.33 ? 0 : r.uniform(0.35, 1) * Math.PI / 2, n = tilted(tilt, r.uniform(0, TAU)).n;
    if (r.random() < 0.5) for (let c = 0; c < 3; c++) n[c] = -n[c];
    const extent = Math.hypot(n[0], n[1]) * REACH + Math.abs(n[2]) * ZTOP / 2 + 2;
    const s = -extent + 2 * extent * age / p.cross_s, tint = r.choice(BRIGHTS);
    const fade = 1 - smooth(clamp((age - p.cross_s) / 1.5, 0, 1));
    G.forEach(([, , x, y, z], i) => {
      const d = dot3([x - C[0], y - C[1], z - C[2]], n) - s;   // > 0: not reached yet
      const v = fade * (Math.exp(-0.5 * (d / p.width_leds) ** 2) + (d < 0 ? p.trail * Math.exp(d / p.trail_leds) : 0));
      for (let c = 0; c < 3; c++) out[i][c] += tint[c] * v;
    });
  }
  return settle(out);
}

export default {
  id: 'blades',
  defaults: BLADES,
  colors: blades,
  second: onSecond,
};
