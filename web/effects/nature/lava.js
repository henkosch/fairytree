import { TAU, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt } from '../lib/tree.js';
import { settle } from '../lib/light.js';

// Lava lamp: soft blobs of hot wax rise through the tree, cool and sink,
// and melt into each other where they meet.
const LAVA = { blobs: 7, speed: 0.22, size_leds: 2.6, wax_1: [255, 45, 0], wax_2: [255, 0, 110], core: [255, 190, 40], seed: 9 };
function lava(t, p) {
  const G = geo(p), blobs = [];
  for (let b = 0; b < p.blobs; b++) {
    const r = Random(p.seed * 31 + b);
    const phase = r.uniform(0, TAU), rate = p.speed * r.uniform(0.6, 1.3);
    const up = 0.5 - 0.5 * Math.cos(phase + rate * t);           // 0 at the bottom, 1 at the top
    const z = ZTOP * (0.04 + 0.86 * up);
    const a = r.uniform(0, TAU) + 0.12 * t * (r.random() < 0.5 ? -1 : 1);
    const out = radiusAt(z) * r.uniform(0.1, 0.6), size = p.size_leds * r.uniform(0.75, 1.3) * (1 - 0.3 * up);
    blobs.push({ P: [out * Math.cos(a), out * Math.sin(a), z], s2: size * size, tint: b % 2 ? p.wax_2 : p.wax_1 });
  }
  return settle(G.map(([, , x, y, z]) => {
    let f = 0;
    const c = [0, 0, 0];
    for (const B of blobs) {
      const w = B.s2 / ((x - B.P[0]) ** 2 + (y - B.P[1]) ** 2 + (z - B.P[2]) ** 2 + 0.3);
      f += w;
      for (let k = 0; k < 3; k++) c[k] += B.tint[k] * w;
    }
    const wax = smooth(clamp((f - 0.8) / 0.5, 0, 1)), haze = 0.1 * smooth(clamp((f - 0.35) / 0.45, 0, 1));
    const hot = smooth(clamp((f - 2.5) / 2.5, 0, 1));
    return lerp3(c.map(v => v / f), p.core, 0.8 * hot).map(v => v * Math.max(wax, haze));
  }));
}

export default {
  id: 'lava',
  defaults: LAVA,
  colors: lava,
  second: onSecond,
};
