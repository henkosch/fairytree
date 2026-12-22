import { TAU, N, clamp, smooth, lerp3, dist3 } from '../lib/math.js';
import { Random, noise3, fbm3 } from '../lib/random.js';
import { tree, tree2, geo, onSecond, bulbId } from '../lib/tree.js';
import { settle, addTo } from '../lib/light.js';
import { alive } from '../lib/time.js';

// Mist drifts sideways through a dark fir wood; red berries glow up in it.
const PINEMIST = { drift_s: 15, pine: [0, 150, 40], mist: [0, 130, 165], berry: [255, 34, 4], shade: [0, 4, 2], berries: 30, berry_s: 5, seed: 844 };
function pineMist(t, p) {
  const G = geo(p), turn = TAU * t / p.drift_s, c0 = Math.cos(turn), s0 = Math.sin(turn);
  const out = G.map(([, , x, y, z], i) => {
    const X = c0 * x + s0 * y, Y = c0 * y - s0 * x;
    const n = smooth(clamp((fbm3(p.seed, 0.22 * X, 0.22 * Y, 0.2 * z - 0.12 * t) - 0.42) / 0.2, 0, 1));
    const px = p.shade.slice();
    addTo(px, lerp3(p.pine, p.mist, noise3(p.seed + 5, 0.15 * X, 0.15 * Y, 0.12 * z)), n * alive(t, p, bulbId(p, i)));
    return px;
  });
  for (let k = 0; k < p.berries; k++) {
    const s = t / p.berry_s + k / p.berries, gen = Math.floor(s), r = Random(p.seed * 61 + k * 100 + gen);
    const at = [...tree, ...tree2][r.randrange(2 * N)];
const w0 = Math.sin(Math.PI * (s - gen)) ** 2;
    G.forEach((L, i) => {
      const w = w0 * Math.exp(-0.5 * dist3(L, at.slice(2)) ** 2 / 0.6);
      if (w > 0.002) for (let c = 0; c < 3; c++) out[i][c] += (p.berry[c] - out[i][c]) * w;
    });
  }
  return settle(out);
}

export default {
  id: 'pine_mist',
  mood: 'calm',
  defaults: PINEMIST,
  colors: pineMist,
  second: onSecond,
};
