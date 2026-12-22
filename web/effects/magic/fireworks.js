import { TAU, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { ZTOP, geo, radiusAt, onSurface } from '../lib/tree.js';
import { blank, glow, settle } from '../lib/light.js';

// Rockets climb the tree and burst into shells of sparks that sink,
// cool to embers and crackle out.
const FW_COLORS = [[255, 25, 0], [255, 150, 15], [30, 255, 60], [40, 90, 255], [255, 0, 150], [255, 215, 170], [150, 40, 255]];
const FIREWORKS = { every_s: 1.7, rise_s: 1.0, life_s: 2.4, burst_leds: 7, shell_leds: 1.1, gravity: 2.2, ember: [255, 40, 0], seed: 2024 };
function fireworks(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 0]), span = 1.2 * p.rise_s + p.life_s;
  for (let k = Math.max(0, Math.floor((t - span) / p.every_s) - 1); k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 7 + k);
    const launch = k * p.every_s + r.uniform(0, 0.5 * p.every_s), rise = p.rise_s * r.uniform(0.8, 1.2);
    const a0 = r.uniform(0, TAU), zb = ZTOP * r.uniform(0.4, 0.85), size = p.burst_leds * r.uniform(0.7, 1.25);
    const outer = r.choice(FW_COLORS), inner = r.random() < 0.4 ? r.choice(FW_COLORS) : outer;
    const age = t - launch;
    if (age < 0 || age > rise + p.life_s) continue;
    if (age < rise) {
      // The rocket: a hot head and a sputtering tail, slowing near the top.
      const u = age / rise, z = zb * (1 - (1 - u) ** 2), a = a0 + 0.5 * u;
      glow(out, G, onSurface(a, z, 0.3), 0.7, [255, 190, 90]);
      for (let j = 1; j < 6; j++)
        glow(out, G, onSurface(a - 0.03 * j, z - 1.1 * j, 0.3), 0.6, p.ember, 0.55 * (1 - j / 6) * noise(k * 9 + j, t * 9));
      continue;
    }
    const tau = age - rise, f = tau / p.life_s;
    const R = size * (1 - Math.exp(-3.2 * tau)), drop = 0.5 * p.gravity * tau * tau;
    const C = onSurface(a0, zb, -0.45 * radiusAt(zb));
    C[2] -= drop;
    if (tau < 0.18) glow(out, G, C, 2.4, [255, 240, 225], 1.6 * (1 - tau / 0.18));
    const fade = (1 - f) ** 1.6, cool = smooth(clamp((f - 0.35) / 0.5, 0, 1));
    const c1 = lerp3(outer, p.ember, cool), c2 = lerp3(inner, p.ember, cool);
    const crackle = Math.floor(t * 14) + k * 1000;
    for (let i = 0; i < G.length; i++) {
      const L = G[i], d = Math.sqrt((L[2] - C[0]) ** 2 + (L[3] - C[1]) ** 2 + (L[4] - C[2]) ** 2);
      if (d > R + 4) continue;
      const a = fade * Math.exp(-0.5 * ((d - R) / p.shell_leds) ** 2);
      const b = fade * 0.8 * Math.exp(-0.5 * ((d - 0.55 * R) / p.shell_leds) ** 2);
      const px = out[i];
      for (let c = 0; c < 3; c++) px[c] += c1[c] * a + c2[c] * b;
      if (f > 0.5 && d < R + 1 && h01(crackle * 211 + i) > 0.88) {
        const s = 2.2 * (1 - f);
        px[0] += 255 * s; px[1] += 225 * s; px[2] += 190 * s;
      }
    }
  }
  return settle(out);
}

export default {
  id: 'fireworks',
  mood: 'party',
  flashes: true,
  defaults: FIREWORKS,
  colors: fireworks,
};
