import { TAU, tilted, dot3 } from '../lib/math.js';
import { h01 } from '../lib/random.js';
import { ZTOP, geo, onSecond } from '../lib/tree.js';
import { settle } from '../lib/light.js';

// A spiral galaxy turns inside the tree, tilted, its axis slowly wobbling:
// a bright core, blue arms edged with pink dust, and scattered stars.
const GALAXY = { spin_s: 16, tilt_deg: 40, wobble_s: 45, arms: 2, twist: 0.5, thick_leds: 1.8, core: [255, 190, 110], arm: [40, 90, 255], dust: [255, 20, 150], stars: [200, 210, 255], seed: 5 };
function galaxy(t, p) {
  const G = geo(p), C = [0, 0, ZTOP * 0.5];
  const { n, e1, e2 } = tilted(p.tilt_deg * Math.PI / 180, TAU * t / p.wobble_s);
  const spin = TAU * t / p.spin_s, size = ZTOP * 0.4;
  return settle(G.map(([, , x, y, z], i) => {
    const v = [x - C[0], y - C[1], z - C[2]];
    const h = dot3(v, n), a1 = dot3(v, e1), a2 = dot3(v, e2), r = Math.hypot(a1, a2);
    const phase = p.arms * (Math.atan2(a2, a1) - spin) - p.twist * r;
    const thick = p.thick_leds * (1 + 2 * Math.exp(-r / 3)), disk = Math.exp(-r / size) * Math.exp(-0.5 * (h / thick) ** 2);
    const arm = disk * (0.5 + 0.5 * Math.cos(phase)) ** 3, dust = disk * (0.5 + 0.5 * Math.cos(phase - 0.9)) ** 6;
    const core = 1.6 * Math.exp(-((r * r + 2 * h * h) / 9));
    const out = [0, 1, 2].map(k => p.arm[k] * arm + p.dust[k] * dust + p.core[k] * core);
    if (h01(p.seed * 1000 + i + 400 * (p.string || 1)) > 0.93) {
      const tw = 0.3 * (0.5 + 0.5 * Math.sin(1.7 * t + i));
      for (let k = 0; k < 3; k++) out[k] += p.stars[k] * tw;
    }
    return out;
  }));
}

export default {
  id: 'galaxy',
  defaults: GALAXY,
  colors: galaxy,
  second: onSecond,
};
