import { TAU, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random, h01, noise, fbm3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt, REACH, bulbId } from '../lib/tree.js';
import { glow, settle, glints } from '../lib/light.js';

// A magic potion in a flask: the glowing liquid fills the lower tree, its
// colours swirling, and every so often it is given a push and sloshes from
// side to side, splashing drops at the high edge; bubbles rise inside.
const FLASK = { level: 0.45, slosh_s: 2.6, tilt: 0.55, push_s: 11, liquid_1: [150, 0, 255], liquid_2: [255, 0, 140], liquid_3: [0, 150, 255], surface: [255, 170, 255], seed: 91 };
function flask(t, p) {
  const G = geo(p), k = Math.floor(t / p.push_s), r = Random(p.seed * 7 + k), age = t - k * p.push_s;
  const dir = r.uniform(0, TAU), amp = p.tilt * Math.exp(-age / 4.5), swing = TAU * age / p.slosh_s;
  const lean = amp * Math.sin(swing) + 0.06 * Math.sin(TAU * t / (0.7 * p.slosh_s));
  const level = p.level * ZTOP, slope = Math.tan(lean) * 2.2;
  const surfaceAt = (x, y) => level + slope * (x * Math.cos(dir) + y * Math.sin(dir)) + 0.35 * Math.sin(0.8 * x + 3 * t) * Math.sin(0.7 * y - 2.4 * t);
  const out = G.map(([, , x, y, z], i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5, top = surfaceAt(x, y), depth = top - z;
    if (depth < -1.5) return p.liquid_1.map(c => c * 0.4 * glints(t, s, 2.5, 0.2, 0.05, 0.3));   // a faint glittering vapour
    const meniscus = Math.exp(-0.5 * (depth / 0.7) ** 2) * (0.7 + 0.3 * noise(s, 2 * t));
    if (depth <= 0) return p.surface.map(c => c * meniscus);
    const swirl = fbm3(p.seed, 0.2 * x + 0.3 * Math.sin(0.4 * t), 0.2 * y, 0.2 * z - 0.2 * t);
    const tint = swirl < 0.5 ? lerp3(p.liquid_1, p.liquid_2, smooth(clamp((swirl - 0.3) / 0.2, 0, 1))) : lerp3(p.liquid_2, p.liquid_3, smooth(clamp((swirl - 0.5) / 0.2, 0, 1)));
    const vein = smooth(clamp((fbm3(p.seed + 9, 0.3 * x, 0.3 * y + 0.2 * t, 0.25 * z - 0.3 * t) - 0.5) / 0.15, 0, 1));
    const glow = (0.08 + 0.8 * vein) * (0.6 + 0.4 * noise(s + 1, 0.5 * t)) * (0.6 + 0.4 * (1 - z / Math.max(top, 1)));
    return tint.map((c, j) => c * glow + p.surface[j] * meniscus + 255 * 0.8 * glints(t, s + 2, 3, 0.3));
  });
  // Drops thrown up at the high edge of each big swing.
  for (let n = 0; n < 8; n++) {
    const peak = (n + 0.25) * p.slosh_s / 2, since = age - peak;
    if (since < 0 || since > 0.9 || p.tilt * Math.exp(-peak / 4.5) < 0.2) continue;
    const side = n % 2 ? -1 : 1, edge = 0.7 * REACH * side;
    for (let d = 0; d < 3; d++) {
      const dr = Random(p.seed * 11 + k * 100 + n * 10 + d), up = dr.uniform(6, 9), inward = -side * dr.uniform(1, 3);
      const a = dir + dr.uniform(-0.6, 0.6);
      const x = (edge + inward * since) * Math.cos(a), y = (edge + inward * since) * Math.sin(a);
      const z = surfaceAt(x, y) + up * since - 10 * since * since;
      if (z > surfaceAt(x, y) - 0.5) glow(out, G, [x, y, z], 0.6, p.surface, 1.2);
    }
  }
  // Bubbles.
  for (let b = 0; b < 5; b++) {
    const period = 2.2 + 0.4 * b, shift = h01(p.seed + b) * period, j = Math.floor((t + shift) / period);
    const br = Random(p.seed * 13 + b * 1000 + j), u = (t + shift) / period - j;
    const a = br.uniform(0, TAU) + 2 * u, z = (level - 1) * u, out2 = radiusAt(z) * br.uniform(0.3, 0.9);
    glow(out, G, [out2 * Math.cos(a), out2 * Math.sin(a), z], 0.7, [255, 220, 255], 0.9);
  }
  return settle(out);
}

export default {
  id: 'flask',
  defaults: FLASK,
  colors: flask,
  second: onSecond,
};
