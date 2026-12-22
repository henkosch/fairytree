import { TAU, clamp } from '../lib/math.js';
import { Random, noise3 } from '../lib/random.js';
import { ZTOP, geo, onSurface } from '../lib/tree.js';
import { glow, settle } from '../lib/light.js';

// A thunderstorm: dark clouds drift over the tree, and now and then a
// jagged, branching bolt strikes down it, flickers and leaves a glow.
const STORM = { every_s: 2.4, bolt: [210, 215, 255], after: [110, 40, 255], clouds: [0, 0, 45], seed: 44 };
function boltPath(r) {
  const pts = [];
  const walk = (a, z, steps, drift, main) => {
    for (let s = 0; s < steps && z > 0; s++) {
      pts.push([a, z, main]);
      a += drift + r.uniform(-0.22, 0.22); z -= 0.9;
      if (main && r.random() < 0.12) walk(a, z, r.randrange(5) + 4, r.uniform(-0.35, 0.35), false);
    }
  };
  walk(r.uniform(0, TAU), ZTOP * r.uniform(0.85, 1), Math.round(ZTOP * r.uniform(0.6, 1.05)), r.uniform(-0.05, 0.05), true);
  return pts;
}
function storm(t, p) {
  const G = geo(p);
  const out = G.map(([, , x, y, z]) => {
    const c = clamp((noise3(p.seed, 0.22 * x + 0.15 * t, 0.22 * y, 0.15 * z - 0.05 * t) - 0.3) / 0.5, 0, 1);
    return p.clouds.map(v => v * c);
  });
  for (let k = Math.floor(t / p.every_s) - 1; k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 37 + k), age = t - (k * p.every_s + r.uniform(0, 0.6 * p.every_s));
    if (age < 0 || age > 1.8) continue;
    // Three strokes down the same channel, each weaker, then the afterglow.
    let flick = 0;
    [0, 0.09, 0.22].forEach((s, j) => { if (age >= s) flick = Math.max(flick, (1 - 0.25 * j) * Math.exp(-(age - s) / 0.05)); });
    const after = 0.45 * Math.exp(-age / 0.6);
    for (const [a, z, main] of boltPath(r)) {
      const P = onSurface(a, z, 0.2);
      glow(out, G, P, main ? 0.75 : 0.55, p.bolt, flick * (main ? 1.4 : 0.9));
      glow(out, G, P, main ? 1.1 : 0.8, p.after, after);
    }
    // The sky lights up the whole tree for a moment.
    for (const px of out) for (let c = 0; c < 3; c++) px[c] += p.bolt[c] * 0.12 * flick;
  }
  return settle(out);
}

export default {
  id: 'storm',
  mood: 'party',
  flashes: true,
  defaults: STORM,
  colors: storm,
};
