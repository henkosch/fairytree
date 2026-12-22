import { TAU, rgb, turnBy } from '../lib/math.js';
import { noise } from '../lib/random.js';
import { geo, heightOf, wire } from '../lib/tree.js';
import { settle } from '../lib/light.js';
import { happenings } from '../lib/time.js';

export const AURORA = {
  sky: [3, 3, 32], mint: [0, 136, 74], violet: [94, 0, 100], ice: [65, 84, 62],
  bend_s: TAU / 0.63, fold_s: TAU / 0.8, mint_s: TAU / 0.93, violet_s: TAU / 0.68, silk_s: TAU / 1.6,
};
export function aurora(t, p) {
  const [b1, b2, m, v, s] = ['bend_s', 'fold_s', 'mint_s', 'violet_s', 'silk_s'].map(k => TAU * t / p[k]);
  const { step } = wire(p);
  return geo(p).map((_, i) => {
    const a = TAU * (i * step) / 200;
    const bend = 0.8 * Math.sin(3 * a + b1) + 0.42 * Math.cos(7 * a - b2);
    const mint = (0.5 + 0.5 * Math.cos(4 * a - m + bend)) ** 3;
    const violet = (0.5 + 0.5 * Math.sin(5 * a + v - 0.7 * bend)) ** 4;
    const silk = (0.5 + 0.5 * Math.cos(13 * a + s + 2 * bend)) ** 6;
    const edge = silk * mint;
    return rgb(...[0, 1, 2].map(k => p.sky[k] + p.violet[k] * violet + p.mint[k] * mint + p.ice[k] * edge));
  });
}

// Northern lights as real curtains: they fold round the tree, rays hang
// straight down, mint low and violet high.
export function aurora3d(t, p) {
  const [b1, b2, m, v, s] = ['bend_s', 'fold_s', 'mint_s', 'violet_s', 'silk_s'].map(k => TAU * t / p[k]);
  return geo(p).map(L => {
    const a = L.angle, h = heightOf(L);
    const bend = 0.8 * Math.sin(3 * a + b1 + 1.5 * h) + 0.42 * Math.cos(7 * a - b2 - h);
    const mint = (0.5 + 0.5 * Math.cos(4 * a - m + bend)) ** 3 * (0.35 + 0.65 * Math.exp(-(((h - 0.4) / 0.3) ** 2)));
    const violet = (0.5 + 0.5 * Math.sin(5 * a + v - 0.7 * bend)) ** 4 * (0.3 + 0.7 * h);
    const silk = (0.5 + 0.5 * Math.cos(13 * a + s + 2 * bend)) ** 6;
    return rgb(...[0, 1, 2].map(k => p.sky[k] + p.violet[k] * violet + p.mint[k] * mint + p.ice[k] * silk * mint));
  });
}

// Northern lights that burn low and then flare: now and then a surge runs
// sideways round the tree, the curtains blaze up behind its bright edge,
// the rays shiver, and it all sinks back.
const SURGING = { ...AURORA, surge_s: 5, speed_leds: 6, rest: 0.25, seed: 131 };
function surging(t, p) {
  const [b1, b2, m, v, s] = ['bend_s', 'fold_s', 'mint_s', 'violet_s', 'silk_s'].map(k => TAU * t / p[k]);
  const surges = happenings(t, p.surge_s, p.seed, 7);
  return settle(geo(p).map((L, i) => {
    const { angle: a, x, y, z } = L, h = heightOf(L), round = Math.max(Math.hypot(x, y), 2);
    const bend = 0.8 * Math.sin(3 * a + b1 + 1.5 * h) + 0.42 * Math.cos(7 * a - b2 - h);
    const mint = (0.5 + 0.5 * Math.cos(4 * a - m + bend)) ** 3 * (0.35 + 0.65 * Math.exp(-(((h - 0.4) / 0.3) ** 2)));
    const violet = (0.5 + 0.5 * Math.sin(5 * a + v - 0.7 * bend)) ** 4 * (0.3 + 0.7 * h);
    let lift = p.rest, edge = 0, shiver = 0;
    for (const u of surges) {
      const age = t - u.at, fade = Math.exp(-age / 3.5) * u.size;
      const e = Math.abs(turnBy(a, u.angle)) * round + 0.4 * Math.abs(z - u.point.z) - p.speed_leds * age;
      edge += fade * Math.exp(-0.5 * (e / 1.1) ** 2);
      if (e < 0) { lift += 1.8 * fade * Math.exp(e / (3 * p.speed_leds)); shiver += fade * Math.exp(e / (2 * p.speed_leds)); }
    }
    const silk = (0.5 + 0.5 * Math.cos(13 * a + s + 2 * bend + 3 * shiver * Math.sin(9 * t))) ** 6;
    const rays = silk * mint * (1 + 2 * shiver) * (0.6 + 0.8 * noise(p.seed * 1000 + i, 6 * t) * Math.min(1, shiver));
    return [0, 1, 2].map(k => p.sky[k] * Math.min(1, 0.35 + 0.4 * lift) + (p.violet[k] * violet + p.mint[k] * mint + p.ice[k] * rays) * lift + [140, 255, 200][k] * edge * (0.4 + 0.6 * mint));
  }));
}

export default [{
  id: 'aurora',
  mood: 'calm',
  defaults: AURORA,
  colors: aurora,
}, {
  id: 'aurora_3d',
  mood: 'calm',
  defaults: AURORA,
  colors: aurora3d,
}, {
  id: 'aurora_surging',
  mood: 'calm',
  defaults: SURGING,
  colors: surging,
}];
