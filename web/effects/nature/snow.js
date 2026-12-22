import { TAU, N, clamp, smooth } from '../lib/math.js';
import { Random, noise } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface } from '../lib/tree.js';
import { blank, glow, settle } from '../lib/light.js';

// Snowflakes drift down around the tree, settle on the branches and melt;
// now and then a flurry whirls everything round and blows the snow away.
const SNOW = {
  count: 36, fall_min_s: 7, fall_max_s: 13, melt_s: 7, spin: 0.25, night: [0, 0, 5], flake: [210, 225, 255],
  blanket: 0.3, gust_every_s: 45, gust_s: 5, seed: 1212,
};
function snow(t, p) {
  const G = geo(p), out = blank(p.night);
  // The flurry: two whole turns and a lift, so the snow lands where it was.
  const cycle = Math.floor(t / p.gust_every_s), gustAt = cycle * p.gust_every_s + 0.75 * p.gust_every_s;
  const g = clamp((t - gustAt) / p.gust_s, 0, 1), swirl = 2 * TAU * smooth(g), lift = 2.5 * Math.sin(Math.PI * g);
  const top = ZTOP + 3, period = p.fall_max_s + p.melt_s + 2;
  for (let k = 0; k < p.count; k++) {
    const shifted = t + k * period / p.count, gen = Math.floor(shifted / period), local = shifted - gen * period;
    const r = Random(p.seed * 100 + k * 1000 + gen);
    const a0 = r.uniform(0, TAU), land = ZTOP * r.uniform(0, 0.9) ** 1.3, fall = r.uniform(p.fall_min_s, p.fall_max_s) * (top - land) / top;
    const glint = 0.6 + 0.4 * noise(p.seed + k, t * 3);
    if (local < fall) {
      const u = local / fall, z = top - (top - land) * u + lift;
      const a = a0 + p.spin * local + 0.3 * Math.sin(1.3 * local + k) + swirl;
      glow(out, G, onSurface(a, z, 0.6), 0.85, p.flake, glint);
    } else if (local < fall + p.melt_s) {
      // Settled: it glitters a little and fades as it melts.
      const a = a0 + p.spin * fall + 0.3 * Math.sin(1.3 * fall + k) + swirl;
      const melt = (1 - (local - fall) / p.melt_s) ** 1.3 * (1 - Math.sin(Math.PI * g));
      glow(out, G, onSurface(a, land + lift, 0.2), 0.7, p.flake, 0.55 * melt * glint);
    }
  }
  // Snow piles up on the lowest branches until the flurry takes it.
  let pile;
  if (t < gustAt) { const since = gustAt - p.gust_every_s + p.gust_s; pile = smooth(clamp((t - since) / (gustAt - since), 0, 1)); }
  else if (g < 1) pile = 1 - smooth(g);
  else pile = smooth(clamp((t - gustAt - p.gust_s) / (p.gust_every_s - p.gust_s), 0, 1));
  for (let i = 0; i < N; i++) {
    const w = p.blanket * pile * Math.exp(-G[i][4] / 1.6);
    for (let c = 0; c < 3; c++) out[i][c] += p.flake[c] * w;
  }
  return settle(out);
}

export default {
  id: 'snow',
  defaults: SNOW,
  colors: snow,
  second: onSecond,
};
