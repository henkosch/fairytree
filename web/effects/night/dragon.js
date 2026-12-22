import { TAU, smooth, lerp3 } from '../lib/math.js';
import { Random, h01 } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface, bulbId } from '../lib/tree.js';
import { glow, addTo } from '../lib/light.js';
import { dimmed, awake, slow } from '../lib/dim.js';

// A dragon sleeps in the tree: its belly glows with every slow breath, and
// breathing out it lets a few sparks go, which float up and die.
const DRAGON = { breath_s: 9, scale: [2, 11, 5], belly: [85, 9, 0], spark: [95, 38, 4], seed: 1122 };
function dragon(t, p) {
  const G = geo(p), k = Math.floor(t / p.breath_s), u = t / p.breath_s - k;
  // In for two fifths of the time, out for the rest.
  const lungs = u < 0.4 ? smooth(u / 0.4) : 1 - smooth((u - 0.4) / 0.6), heart = [0, 0, 0.3 * ZTOP];
  const out = G.map((L, i) => {
    const id = bulbId(p, i), lit = awake(t, p, id), px = p.scale.map(v => v * lit * (0.4 + 0.6 * slow(t, p, id)));
    const d = Math.hypot(L[2], L[3], 0.75 * (L[4] - heart[2])), size = 3.6 + 2.6 * lungs;
    addTo(px, p.belly, (0.12 + 0.88 * lungs) * Math.exp(-0.5 * (d / size) ** 2) * (h01(id * 29) < 0.6 ? 1 : 0.12));
    return px;
  });
  for (let q = 0; q < 10; q++) for (const back of [0, 1]) {
    const r = Random(p.seed * 13 + (k - back) * 50 + q), age = t - (k - back) * p.breath_s - p.breath_s * r.uniform(0.42, 0.75), life = r.uniform(4.5, 7);
    if (age < 0 || age > life) continue;
    const v = age / life, a = r.uniform(0, TAU) + 0.35 * Math.sin(0.7 * age + q), z = ZTOP * r.uniform(0.35, 0.5) + 1.7 * age;
    glow(out, G, onSurface(a, z), 0.85, lerp3(p.spark, p.belly, v), smooth(Math.min(1, age / 0.9)) * (1 - v) ** 1.4);
  }
  return dimmed(out);
}

export default {
  id: 'dragon',
  mood: 'night',
  defaults: DRAGON,
  colors: dragon,
  second: onSecond,
};
