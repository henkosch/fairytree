import { TAU, clamp, smooth, dist3 } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { ZTOP, geo, onSurface, bulbId, wide } from '../lib/tree.js';
import { glow, settle, addTo, tintTo } from '../lib/light.js';

// A sleeping village: windows light and go dark on the hillside, somebody
// walks the road with a lantern, stars above, now and then one falls.
const VILLAGE = { night: [1, 3, 18], lamp: [255, 60, 6], star: [185, 205, 255], moon: [255, 205, 130], seed: 1033 };
const WINDOWS = [[255, 120, 18], [255, 95, 10], [255, 160, 65], [255, 60, 12]];
function village(t, p) {
  const G = geo(p), line = L => 0.6 + 0.05 * Math.sin(2 * L.angle + 1);
  const out = G.map((L, i) => {
    const id = bulbId(p, i), h = L.z / ZTOP, px = p.night.slice(), r = k => h01(p.seed * 31 + id * 5 + k);
    if (h < line(L) - 0.03) {
      if (r(0) < 0.5) {
        // A window: someone comes home, sits by a candle, goes to bed.
        const cycle = 13 + 14 * r(1), s = (t / cycle + r(2)) % 1 * cycle, stay = cycle * (0.4 + 0.3 * r(3));
        const on = smooth(clamp(s / 0.5, 0, 1)) * (1 - smooth(clamp((s - stay) / 1.2, 0, 1)));
        addTo(px, WINDOWS[Math.floor(4 * r(4))], on * (0.55 + 0.45 * noise(p.seed + id, (r(3) < 0.4 ? 4 : 0.9) * t)));
      }
    } else if (r(0) < 0.75) addTo(px, p.star, 0.08 + 0.9 * smooth(clamp((noise(p.seed + 3 * id, 0.9 * t) - 0.45) / 0.5, 0, 1)));
    return px;
  });
  const walk = 0.33 * t, road = ZTOP * (0.27 + 0.1 * Math.sin(walk * 1.7));
  const lamp = onSurface(walk, road + 0.25 * Math.sin(5 * t)), hang = onSurface(1.2 - 0.11 * t, 0.84 * ZTOP);
  G.forEach((L, i) => {
    tintTo(out[i], p.lamp, Math.exp(-0.5 * dist3(L, lamp) ** 2 / (1.5 + wide(0) ** 2)));
    tintTo(out[i], p.moon, 0.95 * Math.exp(-0.5 * dist3(L, hang) ** 2 / (1.6 + wide(0) ** 2)));
  });
  const every = 12, k = Math.floor(t / every), r = Random(p.seed * 17 + k), s = t - k * every - r.uniform(0, 7), a0 = r.uniform(0, TAU), dir = r.random() < 0.5 ? -1 : 1;
  for (let g = 0; g <= 40; g++) {                                 // its tail stays where it flew and fades
    const born = g * 0.025, age = s - born;
    if (age > 0) glow(out, G, onSurface(a0 + dir * 1.7 * born, ZTOP * (0.98 - 0.36 * born)), 0.7, [215, 228, 255], 0.6 * smooth(Math.min(1, age / 0.06)) * Math.exp(-age / 0.28));
  }
  return settle(out);
}

export default {
  id: 'village',
  mood: 'calm',
  defaults: VILLAGE,
  colors: village,
};
