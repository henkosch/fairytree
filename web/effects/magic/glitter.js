import { TAU, clamp, smooth, tilted, dot3, dist3 } from '../lib/math.js';
import { Random, h01, noise, fbm3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, REACH, bulbId } from '../lib/tree.js';
import { settle, glints } from '../lib/light.js';
import { happenings } from '../lib/time.js';

// Gold glitter: a warm amber shimmer, clouds of gold dust drifting down
// through it, sharp glints everywhere, and now and then a sheen of light
// sweeping across that sets a whole band of them sparkling.
const GLITTER = { base: [22, 8, 0], gold: [255, 150, 15], glint: [255, 235, 180], sheen_s: 7, seed: 83 };
function glitter(t, p) {
  const G = geo(p), k = Math.floor(t / p.sheen_s), r = Random(p.seed * 5 + k);
  const n = tilted(r.uniform(0.5, 1.2), r.uniform(0, TAU)).n, age = t - k * p.sheen_s;
  const extent = REACH + ZTOP / 2, front = -extent + 2 * extent * age / 2.5;
  return settle(G.map(([, , x, y, z], i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5;
    const shimmer = 0.2 + 1.1 * noise(s, (0.4 + 0.6 * h01(s + 1)) * t) ** 2;
    const cloud = smooth(clamp((fbm3(p.seed, 0.25 * x + 0.2 * Math.sin(0.3 * t), 0.25 * y, 0.18 * z + 0.25 * t) - 0.55) / 0.15, 0, 1));
    const sheen = Math.exp(-0.5 * ((dot3([x, y, z - ZTOP / 2], n) - front) / 1.5) ** 2);
    const glint = glints(t, s, 1.6, 0.25 + 0.5 * cloud) + sheen * glints(t, s + 3, 0.25, 0.6);
    return [0, 1, 2].map(c => p.base[c] * shimmer + p.gold[c] * 0.75 * cloud * shimmer + p.glint[c] * glint);
  }));
}

// Gold glitter in the dark: now and then a wave of light spreads from a
// point, and the glitter behind it bursts into glints and glows warm.
const GLITTER_WAVE = { ...GLITTER, every_s: 4.5, speed_leds: 7, wave_seed: 179 };
function glitterWave(t, p) {
  const G = geo(p), waves = happenings(t, p.every_s, p.wave_seed, 7);
  return settle(G.map((L, i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5;
    const shimmer = 0.2 + 1.1 * noise(s, (0.4 + 0.6 * h01(s + 1)) * t) ** 2;
    let warm = 0, burst = glints(t, s, 2.5, 0.12), edge = 0;
    for (const w of waves) {
      const e = dist3(L, w.P) - p.speed_leds * (t - w.at);
      if (e < 0) {
        const since = -e / p.speed_leds;
        warm += w.size * Math.exp(-since / 1.0);
        burst += glints(t, s + 11 * Math.round(w.at * 10), 0.15, 0.8 * Math.exp(-since / 0.9));
      }
      edge += w.size * Math.exp(-0.5 * (e / 1.1) ** 2) * Math.exp(-(t - w.at) / 3);
    }
    return [0, 1, 2].map(c => p.base[c] * shimmer + p.gold[c] * 0.6 * warm * shimmer + p.glint[c] * (burst + 0.8 * edge));
  }));
}

export default [{
  id: 'glitter',
  defaults: GLITTER,
  colors: glitter,
  second: onSecond,
}, {
  id: 'glitter_wave',
  defaults: GLITTER_WAVE,
  colors: glitterWave,
  second: onSecond,
}];
