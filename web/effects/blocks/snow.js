import { TAU, turnBy } from '../lib/math.js';
import { Random, noise } from '../lib/random.js';
import { ZTOP, allLeds, radiusAt, wide } from '../lib/tree.js';
import { wholeTree } from './canvas.js';
import { amount, colors, direction, size, speed } from './settings.js';
import { often, pick, recent, rise, soft } from './tools.js';

// Flakes sink, sway, settle on the branches and melt. Upwards they are
// lanterns, bubbles or embers: more alike, and lit until they go out. A flake shares the
// same light among the bulbs nearest to it, on the surface or deep inside, so
// it glides from one to the next instead of blinking.
// All layers of snow together have so many flakes, or a recipe full of them would be too slow.
const PACE = 2.4, MOST_FLAKES = 180;
export default {
  id: 'snow', blend: 'cover', strength: 1,
  settings: [colors('#e1e8ff', '#6e96ff'), speed(), size(), amount(), direction('down', 'up')],
  paint(t, s, on) {
    const T = t * s.speed, up = s.direction === 'up', melting = up ? 2 : 6, top = ZTOP + 2;
    // Fewer flakes if they are large, or the LEDs few, or it would be all snow; among many LEDs a flake has more to share.
    const lasts = top / (0.65 * PACE) + melting, every = Math.max(0.5 * Math.max(1, s.size) / often(s.amount) / Math.min(1, allLeds.length / 250), lasts * s.alike / MOST_FLAKES), plenty = Math.max(1, allLeds.length / 400);
    const w = wide(soft(0.85 * s.size ** 0.8, 3 * s.speed)), reach = 3 * w, breeze = 1.8 * (noise(s.seed + 1, 0.11 * T) - 0.5);
    recent(T, every, lasts, k => {
      const r = Random(s.seed * 1013 + k), born = (k + 0.9 * r.random()) * every;
      // It comes in thicker and thinner spells.
      if (T < born || r.random() > (up ? 0.7 : 0.35) + 0.9 * noise(s.seed + 2, 0.07 * born)) return;
      const near = up ? 0.4 + 0.3 * r.random() : r.random() ** 1.5, pace = PACE * (0.65 + 0.7 * near), end = ZTOP * (1 - Math.sqrt(r.uniform(0.02, 0.98)));
      const a0 = r.uniform(0, TAU), wave = r.uniform(0.7, 1.2), phase = r.uniform(0, TAU), tint = pick(s.colors, r.randrange(s.colors.length));
      const way = (up ? 0.5 * (ZTOP + end) + 2 : top - end) / pace, age = Math.min(T - born, way), rest = T - born - age;
      if (rest > melting) return;
      const z = up ? pace * age - 2 : top - pace * age, round = Math.max(radiusAt(z), 1.5);
      const settling = up ? 1 : rise(way - age, 0, 1.5);                 // the last bit straight down onto the branch
      const a = a0 + settling * (0.8 * Math.sin(wave * age + phase) + breeze) / round;
      const weight = L => {
        const da = turnBy(L.angle, a) * round, d2 = (L.z - z) ** 2 + da * da;
        return d2 < reach * reach ? Math.exp(-0.5 * d2 / (w * w)) - 0.011 : 0;
      };
      let sum = 0;
      wholeTree().between(z - reach, z + reach, (_, L) => { sum += weight(L); });
      const power = 3 * s.size ** 1.5 * (up ? 1 : 0.4 + 0.8 * near) * (1 - rest / melting) ** 1.6 * rise(age, 0, 0.8) * (0.75 + 0.25 * noise(s.seed * 100 + k, 2 * t));
      on.shelf.between(z - reach, z + reach, (i, L) => { const v = weight(L); if (v > 0) on.add(i, tint, power * plenty * v / (sum + 0.35)); });
    });
  },
};
