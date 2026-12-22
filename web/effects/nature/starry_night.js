import { TAU, tilted, dot3 } from '../lib/math.js';
import { Random, h01, noise, fbm3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface, bulbId } from '../lib/tree.js';
import { glow, settle } from '../lib/light.js';

// A clear winter night: every bulb a star with its own colour, brightness
// and twinkle, the Milky Way turning slowly across, and now and then a
// shooting star.
const NIGHT = { sky: [0, 0, 4], milky: [25, 12, 45], shooting_s: 5, seed: 109 };
const STAR_COLOURS = [[255, 90, 35], [255, 185, 110], [215, 225, 255], [140, 170, 255]];
function night(t, p) {
  const G = geo(p), band = tilted(1.05, 0.03 * t).n;
  const out = G.map(([, , x, y, z], i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5, kind = h01(s + 1);
    const colour = STAR_COLOURS[kind < 0.12 ? 0 : kind < 0.35 ? 1 : kind < 0.82 ? 2 : 3];
    const lot = h01(s), size = lot < 0.45 ? 0 : ((lot - 0.45) / 0.55) ** 3;   // half dark, most faint, a few bright
    const twinkle = (0.7 + 0.6 * (noise(s + 2, 7 * t) - 0.5)) * (0.8 + 0.2 * noise(s + 3, 0.3 * t));
    const milky = Math.exp(-0.5 * (dot3([x, y, z - ZTOP / 2], band) / 2.5) ** 2) * fbm3(p.seed, 0.3 * x, 0.3 * y, 0.3 * z);
    return [0, 1, 2].map(c => p.sky[c] + p.milky[c] * milky * 0.8 + colour[c] * size * twinkle);
  });
  const k = Math.floor(t / p.shooting_s), r = Random(p.seed * 19 + k), age = t - (k + r.uniform(0, 0.7)) * p.shooting_s;
  if (r.random() < 0.75 && age > 0 && age < 1.2) {
    const a0 = r.uniform(0, TAU), z0 = ZTOP * r.uniform(0.55, 0.95), way = r.random() < 0.5 ? -1 : 1, fall = r.uniform(7, 12);
    const where = u => onSurface(a0 + way * 1.6 * u, z0 - fall * u, 0.2);
    const u = Math.min(age / 0.7, 1), fade = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.5;
    if (age < 0.7) glow(out, G, where(u), 0.6, [230, 240, 255], 1.6);
    for (let j = 1; j <= 8; j++) if (u - 0.06 * j > 0) glow(out, G, where(u - 0.06 * j), 0.55, [150, 180, 255], fade * 0.9 * (1 - j / 9));
  }
  return settle(out);
}

export default {
  id: 'night',
  defaults: NIGHT,
  colors: night,
  second: onSecond,
};
