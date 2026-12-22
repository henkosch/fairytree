import { TAU, lerp3, moved } from '../lib/math.js';
import { Random, noise } from '../lib/random.js';
import { ZTOP, allLeds, geo, onSurface } from '../lib/tree.js';
import { blank, glow, settle, blink } from '../lib/light.js';

// Sparklers: a white-hot point wanders over the tree spitting short-lived
// sparks in every direction; they cool from gold to orange, and some
// crackle into tiny forks at the end.
const SPARKLER = { sparklers: 3, sparks_per_s: 90, reach_leds: 5.5, core: [255, 235, 190], hot: [255, 200, 90], cool: [255, 70, 0], wander_s: 13, seed: 97 };
function sparkler(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 0]);
  for (let w = 0; w < p.sparklers; w++) {
    const at = time => {
      const a = TAU * time / p.wander_s + 0.6 * Math.sin(0.5 * time + w) + w * Math.PI;
      const z = ZTOP * (0.5 + 0.32 * Math.sin(TAU * time / (0.77 * p.wander_s) + 2 * w));
      return { a, P: onSurface(a, z, 0.2) };
    };
    const core = at(t), flicker = 0.75 + 0.25 * noise(p.seed + w, 15 * t);
    glow(out, G, core.P, 0.9, p.core, 1.6 * flicker);
    glow(out, G, core.P, 2.6, p.hot, 0.3 * flicker);
    const rate = p.sparks_per_s * Math.min(1, allLeds.length / 200);   // so many on a few LEDs would only flicker
    for (let k = Math.floor((t - 0.45) * rate); k <= Math.floor(t * rate); k++) {
      const r = Random(p.seed * 17 + w * 100003 + k), born = k / rate + r.uniform(0, 1 / rate), life = r.uniform(0.12, 0.4), age = t - born;
      if (age < 0 || age > life) continue;
      const from = at(born), phi = r.uniform(0, TAU), len = p.reach_leds * r.uniform(0.4, 1), u = age / life;
      const e = { x: -Math.sin(from.a) * Math.cos(phi), y: Math.cos(from.a) * Math.cos(phi), z: Math.sin(phi) }, away = { x: Math.cos(from.a), y: Math.sin(from.a), z: 0 };
      const go = len * u ** 0.6, P = moved(from.P, e, go);
      glow(out, G, P, 0.5, lerp3(p.hot, p.cool, u), 1.4 * (1 - u));
      if (u > 0.75 && r.random() < 0.4)
        for (const side of [-1, 1]) glow(out, G, moved(P, away, side * 0.8), 0.4, p.core, 1.2 * blink(u - 0.75, 0.03, 0.08));
    }
  }
  return settle(out);
}

export default {
  id: 'sparkler',
  mood: 'party',
  defaults: SPARKLER,
  colors: sparkler,
};
