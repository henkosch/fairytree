import { TAU, smooth, lerp3 } from '../lib/math.js';
import { Random, h01, noise3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface, bulbId } from '../lib/tree.js';
import { glow, addTo } from '../lib/light.js';
import { dimmed, awake, slow, glimmer } from '../lib/dim.js';

// Deep under the sea: dark blue bulbs, and jellyfish that drift upwards,
// so faint that you see them best when not looking.
const DEEPSEA = { water: [0, 3, 20], violet: [9, 0, 22], jelly: 5, seed: 1133 };
const JELLIES = [[0, 52, 44], [38, 8, 62], [6, 34, 70], [58, 10, 40], [0, 46, 58]];
function deepSea(t, p) {
  const G = geo(p), top = ZTOP + 13;
  const out = G.map((L, i) => {
    const id = bulbId(p, i), lit = awake(t, p, id), px = lerp3(p.water, p.violet, noise3(p.seed, 0.15 * L[2], 0.15 * L[3], 0.1 * L[4] - 0.05 * t)).map(v => v * lit * (0.35 + 0.65 * slow(t, p, id)));
    addTo(px, [0, 40, 34], glimmer(t, p, id, 5, 0.8));
    return px;
  });
  for (let j = 0; j < p.jelly; j++) {
    const time = 34 + 6 * j, s = t / time + h01(p.seed + j), k = Math.floor(s), r = Random(p.seed * 19 + j * 100 + k);
    // It pushes itself up with a slow stroke, then hangs for a moment.
    const stroke = (s - k) * time / 5, z = -6 + top * (Math.floor(stroke) + smooth(stroke - Math.floor(stroke))) * 5 / time, pump = 0.5 + 0.5 * Math.cos(TAU * stroke);
    const a = r.uniform(0, TAU) + 0.4 * Math.sin(0.2 * t + j), P = onSurface(a, z), tint = JELLIES[j % 5];
    glow(out, G, P, 1.5 + 0.35 * pump, tint, 0.95);
    for (let q = 1; q < 4; q++) glow(out, G, onSurface(a + 0.12 * Math.sin(0.8 * t - q), z - 1.3 * q), 0.8, tint, 0.45 * (1 - q / 4.5));
  }
  return dimmed(out);
}

export default {
  id: 'deep_sea',
  mood: 'night',
  defaults: DEEPSEA,
  colors: deepSea,
  second: onSecond,
};
