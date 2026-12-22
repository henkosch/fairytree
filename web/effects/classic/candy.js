import { TAU, mod, rgb, smooth, dist3 } from '../lib/math.js';
import { geo, heightOf, wire } from '../lib/tree.js';
import { settle } from '../lib/light.js';
import { happenings } from '../lib/time.js';

const PALETTE = [[170, 1, 4], [214, 6, 8], [250, 139, 38], [159, 107, 60], [0, 72, 26], [0, 118, 45], [167, 107, 57], [227, 70, 5]];
const CANDY = { ribbon_s: TAU / 1.42, sway_s: TAU / 0.89, shine_s: TAU / 1.95 };
PALETTE.forEach((c, i) => { CANDY['stripe_' + (i + 1)] = c; });
function candy(t, p) {
  const pal = PALETTE.map((_, i) => p['stripe_' + (i + 1)]);
  const [ribbon, sway, shine] = ['ribbon_s', 'sway_s', 'shine_s'].map(k => TAU * t / p[k]);
  const { step } = wire(p);
  return geo(p).map((_, i) => {
    const x = i * step * TAU / 200;
    const pp = 8 * (5 * x - ribbon + 0.62 * Math.sin(sway + 2 * x)) / TAU;
    const j = Math.floor(pp), w = smooth(pp - j);
    const satin = 0.53 + 0.47 * (0.5 + 0.5 * Math.cos(8 * x + shine)) ** 2;
    const a = pal[mod(j, 8)], b = pal[mod(j + 1, 8)];
    return rgb(...[0, 1, 2].map(k => satin * ((1 - w) * a[k] + w * b[k])));
  });
}

// Peppermint ribbons wound round the tree like a candy cane.
function candy3d(t, p) {
  const pal = PALETTE.map((_, i) => p['stripe_' + (i + 1)]);
  const [ribbon, sway, shine] = ['ribbon_s', 'sway_s', 'shine_s'].map(k => TAU * t / p[k]);
  return geo(p).map(L => {
    const a = L.angle, h = heightOf(L);
    const pp = 8 * (a + 2 * TAU * h - ribbon + 0.62 * Math.sin(sway + 2 * TAU * h)) / TAU;
    const j = Math.floor(pp), w = smooth(pp - j);
    const satin = 0.53 + 0.47 * (0.5 + 0.5 * Math.cos(a + 5 * TAU * h + shine)) ** 2;
    const c1 = pal[mod(j, 8)], c2 = pal[mod(j + 1, 8)];
    return rgb(...[0, 1, 2].map(k => satin * ((1 - w) * c1[k] + w * c2[k])));
  });
}

// A dark tree; waves spread from a point now and then and light up the
// peppermint ribbons behind a bright edge, which then slowly go dark.
const CANDY_WAVE = { ...CANDY, every_s: 5, speed_leds: 6, glow_s: 1.2, ambient: 0.05, seed: 173 };
function candyWave(t, p) {
  const G = geo(p), waves = happenings(t, p.every_s, p.seed, 9);
  return settle(candy3d(t, p).map((px, i) => {
    let lit = p.ambient, edge = 0;
    for (const w of waves) {
      const e = dist3(G[i], w.point) - p.speed_leds * (t - w.at);
      if (e < 0) lit += w.size * Math.exp(e / (p.glow_s * p.speed_leds));
      edge += w.size * Math.exp(-0.5 * (e / 1.0) ** 2) * Math.exp(-(t - w.at) / 4);
    }
    return px.map((c, k) => c * Math.min(lit, 1.2) + [255, 225, 170][k] * 0.8 * edge);
  }));
}

export default [{
  id: 'candy_waltz',
  mood: 'calm',
  defaults: CANDY,
  colors: candy,
}, {
  id: 'candy_waltz_3d',
  mood: 'calm',
  defaults: CANDY,
  colors: candy3d,
}, {
  id: 'candy_wave',
  mood: 'party',
  defaults: CANDY_WAVE,
  colors: candyWave,
}];
