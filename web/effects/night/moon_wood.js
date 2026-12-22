import { TAU, clamp, smooth } from '../lib/math.js';
import { Random, h01 } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface, bulbId } from '../lib/tree.js';
import { glow, addTo } from '../lib/light.js';
import { dimmed, awake, slow } from '../lib/dim.js';

// A wood in moonlight: moss, a hint of silver high up, and a few very
// sleepy fireflies that light, float a little and go out.
const MOONWOOD = { moss: [1, 11, 2], bark: [13, 4, 0], silver: [12, 15, 24], fly: [78, 44, 2], flies: 9, seed: 1144 };
function moonWood(t, p) {
  const G = geo(p);
  const out = G.map((L, i) => {
    const id = bulbId(p, i), h = L[4] / ZTOP, lit = awake(t, p, id), px = [0, 0, 0], own = 0.35 + 0.65 * slow(t, p, id);
    addTo(px, h01(id * 31) < 0.6 ? p.moss : p.bark, lit * own * (1 - 0.7 * smooth(clamp((h - 0.45) / 0.4, 0, 1))));
    addTo(px, p.silver, lit * own * smooth(clamp((h - 0.45) / 0.4, 0, 1)));
    return px;
  });
  for (let f = 0; f < p.flies; f++) {
    const cycle = 9 + 1.3 * f, s = t / cycle + h01(p.seed + f), k = Math.floor(s), age = (s - k) * cycle, r = Random(p.seed * 23 + f * 100 + k), lives = 5.5;
    if (age > lives) continue;
    const v = age / lives, a = r.uniform(0, TAU) + 0.12 * age * r.uniform(-1, 1), z = ZTOP * r.uniform(0.05, 0.75) + 0.35 * age + 0.4 * Math.sin(1.1 * age);
    glow(out, G, onSurface(a, z), 0.9, p.fly, Math.sin(Math.PI * v) ** 1.5 * (0.75 + 0.25 * Math.cos(2.4 * age)));
  }
  return dimmed(out);
}

export default {
  id: 'moon_wood',
  mood: 'night',
  defaults: MOONWOOD,
  colors: moonWood,
  second: onSecond,
};
