import { TAU, mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { Random, h01, fbm3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt } from '../lib/tree.js';
import { glow, settle } from '../lib/light.js';

// The tree fills with water: a wavy, foaming surface rises, light ripples
// play underneath and bubbles climb; then it drains away.
const FLOOD = { cycle_s: 32, fill_s: 10, drain_s: 8, top: 0.85, waves_leds: 1.2, deep: [0, 6, 60], shallow: [0, 110, 255], foam: [170, 235, 255], bubbles: 5, seed: 12 };
function flood(t, p) {
  const G = geo(p), c = mod(t, p.cycle_s), hold = Math.max(0, p.cycle_s - p.fill_s - p.drain_s - 3);
  let full;
  if (c < p.fill_s) full = smooth(c / p.fill_s);
  else if (c < p.fill_s + hold) full = 1;
  else full = 1 - smooth(clamp((c - p.fill_s - hold) / p.drain_s, 0, 1));
  const level = -2 + (ZTOP * p.top + 2) * full;
  const out = G.map(([, , x, y, z]) => {
    const surface = level + p.waves_leds * (Math.sin(0.55 * x + 1.4 * t) + Math.sin(0.5 * y - 1.1 * t) + Math.sin(0.35 * (x - y) + 0.8 * t)) / 2;
    const depth = surface - z;
    if (depth < -1.8) return [0, 0, 0];
    const foam = p.foam.map(v => v * Math.exp(-0.5 * (depth / 0.6) ** 2));
    if (depth <= 0) return foam;
    const ripple = fbm3(p.seed, 0.35 * x + 0.3 * t, 0.35 * y - 0.25 * t, 0.2 * z + 0.15 * t);
    const light = 0.4 + 0.9 * smooth(clamp((ripple - 0.45) / 0.2, 0, 1));
    return lerp3(p.shallow, p.deep, clamp(depth / 10, 0, 1)).map((v, k) => v * light + foam[k]);
  });
  // Bubbles climb from the bottom to the surface.
  for (let b = 0; b < p.bubbles && level > 2; b++) {
    const period = 2 + b * 0.37, shift = h01(p.seed + b) * period, k = Math.floor((t + shift) / period);
    const r = Random(p.seed * 53 + b * 1000 + k), age = (t + shift) / period - k, z = (level - 1) * age;
    const a = r.uniform(0, TAU) + 2 * age, out2 = radiusAt(z) * r.uniform(0.3, 0.9);
    glow(out, G, [out2 * Math.cos(a), out2 * Math.sin(a), z], 0.8, p.foam, 1);
  }
  return settle(out);
}

export default {
  id: 'flood',
  defaults: FLOOD,
  colors: flood,
  second: onSecond,
};
