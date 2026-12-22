import { TAU, ramp, dist3 } from '../lib/math.js';
import { Random, h01, noise, fbm3 } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface, REACH } from '../lib/tree.js';
import { glow, settle } from '../lib/light.js';
import { happenings } from '../lib/time.js';

// Flames rising through the whole tree: a turbulent fire that licks up,
// reaches higher in gusts and throws sparks above itself.
const BLAZE = { rise: 1.4, height: 0.6, swirl: 0.25, sparks: 6, spark: [255, 130, 20], seed: 21 };
const FIRE = [[0, [0, 0, 0]], [0.22, [80, 0, 0]], [0.42, [255, 15, 0]], [0.62, [255, 70, 0]], [0.82, [255, 150, 15]], [1, [255, 220, 120]]];
function blaze(t, p) {
  const G = geo(p), reach = p.height * ZTOP * (0.75 + 0.5 * noise(p.seed, 0.25 * t));
  const out = G.map(([, , x, y, z]) => {
    const turn = p.swirl * t + 0.04 * z, c = Math.cos(turn), s = Math.sin(turn);
    const n = fbm3(p.seed, 0.3 * (c * x - s * y), 0.3 * (s * x + c * y), 0.16 * z - 0.5 * p.rise * t);
    const inner = 0.15 * (1 - Math.hypot(x, y) / REACH);
    return ramp(FIRE, (1 - z / reach) * 0.9 + (n - 0.5) * 1.3 + inner);
  });
  for (let b = 0; b < p.sparks; b++) {
    const period = 1.4 + 0.3 * b, shift = h01(p.seed * 3 + b) * period, k = Math.floor((t + shift) / period);
    const r = Random(p.seed * 71 + b * 1000 + k), age = (t + shift) / period - k;
    const z = reach * r.uniform(0.7, 1) + 9 * age, a = r.uniform(0, TAU) + 1.5 * age * r.uniform(-1, 1);
    glow(out, G, onSurface(a, Math.min(z, ZTOP), -0.3), 0.6, p.spark, 1.3 * (1 - age) ** 1.5);
  }
  return settle(out);
}

// Flames that crouch low and then leap: gusts come in from a point now
// and then, and as each passes the fire flares up the tree behind it.
const BLAZE_GUSTY = { ...BLAZE, height: 0.3, every_s: 6, speed_leds: 6, gust_seed: 167 };
function blazeGusty(t, p) {
  const G = geo(p), reach = p.height * ZTOP * (0.85 + 0.3 * noise(p.seed, 0.25 * t));
  const gusts = happenings(t, p.every_s, p.gust_seed, 6);
  const out = G.map(([, , x, y, z]) => {
    const turn = p.swirl * t + 0.04 * z, c = Math.cos(turn), s = Math.sin(turn);
    const n = fbm3(p.seed, 0.3 * (c * x - s * y), 0.3 * (s * x + c * y), 0.16 * z - 0.5 * p.rise * t);
    let boost = 0;
    for (const g of gusts) {
      const e = dist3([0, 0, x, y, z], g.P) - p.speed_leds * (t - g.at);
      if (e < 0) boost += g.size * 0.9 * Math.exp(e / (1.3 * p.speed_leds));
      boost += g.size * 0.35 * Math.exp(-0.5 * (e / 1.2) ** 2);
    }
    const inner = 0.15 * (1 - Math.hypot(x, y) / REACH);
    return ramp(FIRE, (1 - z / reach) * 0.9 + (n - 0.5) * 1.3 + inner + boost * (0.6 + 0.8 * n));
  });
  for (let b = 0; b < p.sparks; b++) {
    const period = 1.4 + 0.3 * b, shift = h01(p.seed * 3 + b) * period, k = Math.floor((t + shift) / period);
    const r = Random(p.seed * 71 + b * 1000 + k), age = (t + shift) / period - k;
    const z = reach * r.uniform(0.7, 1) + 9 * age, a = r.uniform(0, TAU) + 1.5 * age * r.uniform(-1, 1);
    glow(out, G, onSurface(a, Math.min(z, ZTOP), -0.3), 0.6, p.spark, 1.3 * (1 - age) ** 1.5);
  }
  return settle(out);
}

export default [{
  id: 'blaze',
  defaults: BLAZE,
  colors: blaze,
  second: onSecond,
}, {
  id: 'blaze_gusty',
  defaults: BLAZE_GUSTY,
  colors: blazeGusty,
  second: onSecond,
}];
