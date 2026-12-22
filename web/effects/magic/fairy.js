import { TAU, mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random, noise } from '../lib/random.js';
import { ZTOP, geo, onSurface, onTrunk } from '../lib/tree.js';
import { blank, glow, settle } from '../lib/light.js';

// A fairy spirals up the tree trailing glitter, lights the star at the top
// with a shower of gold dust, then spirals back down.
const FAIRY = { climb_s: 18, turns: 4.5, core: [255, 235, 170], gold: [255, 160, 30], rose: [255, 40, 140], violet: [120, 30, 255], trail_s: 2.2, dust: 30, seed: 77 };
function fairy(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 0]);
  const where = s => {
    const u = mod(s, p.climb_s) / p.climb_s;
    const z = (ZTOP + 0.5) * (0.5 - 0.5 * Math.cos(TAU * u)) + 0.8 * Math.sin(9 * TAU * u);
    return onSurface(2 * TAU * p.turns * u + 0.4 * Math.sin(3 * TAU * u), clamp(z, 0, ZTOP + 1), 0.4);
  };
  // The glitter stays where the fairy dropped it, twinkles and fades there.
  // (Grains that move along with her pass the LEDs like beads and strobe.)
  const every = 0.025;
  for (let k = Math.ceil((t - p.trail_s) / every); k * every < t; k++) {
    const age = t - k * every, u = age / p.trail_s;
    const tint = u < 0.5 ? lerp3(p.gold, p.rose, u * 2) : lerp3(p.rose, p.violet, u * 2 - 1);
    glow(out, G, where(k * every), 0.75, tint, 0.375 * smooth(Math.min(1, age / 0.1)) * (1 - u) ** 2 * noise(p.seed + mod(k, 1000), t * 4));
  }
  glow(out, G, where(t), 0.8, p.core, 1.2);
  // The star: a flash at the top, a golden ring running down, falling dust.
  const ts = mod(t, p.climb_s) - p.climb_s / 2;
  if (ts >= 0 && ts < 4) {
    const fade = (1 - ts / 4) ** 2;
    glow(out, G, onTrunk(ZTOP + 1), 2.2, [255, 230, 160], 2 * Math.exp(-1.5 * ts));
    const ring = ZTOP + 1 - 9 * ts;
    for (let i = 0; i < G.length; i++) {
      const w = fade * Math.exp(-0.5 * ((G[i].z - ring) / 1.2) ** 2);
      for (let c = 0; c < 3; c++) out[i][c] += p.gold[c] * 0.8 * w;
    }
    const r = Random(p.seed * 31 + Math.floor(t / p.climb_s));
    for (let k = 0; k < p.dust; k++) {
      const a = r.uniform(0, TAU), speed = r.uniform(2.5, 6), z = ZTOP + 1 - speed * ts;
      if (z > 0) glow(out, G, onSurface(a + 0.25 * ts, z, 0.2), 0.6, p.gold, fade * noise(p.seed + 500 + k, t * 6));
    }
  }
  return settle(out);
}

export default {
  id: 'fairy',
  mood: 'calm',
  defaults: FAIRY,
  colors: fairy,
};
