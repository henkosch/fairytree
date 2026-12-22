import { N, TAU, clamp, smooth, lerp3, turnBy, dist3 } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt, onSurface } from '../lib/tree.js';
import { settle, blink } from '../lib/light.js';

// A sea glowing in the dark, like plankton at night. Every bulb breathes
// on its own in deep blue and teal, and now and then glints. Something
// touches the water: a wave of sparks spreads over the tree, bulb by bulb,
// some flashing twice, and leaves a teal afterglow. Sometimes a second
// touch follows close by. Now and then a violet jellyfish drifts up,
// its bell pulsing, sparkling tentacles trailing.
const SEA = { calm: [0, 22, 85], teal: [0, 75, 85], spark: [90, 230, 255], white: [225, 245, 255], wave_s: 5, reach_leds: 12, speed_leds: 7, glint_s: 6, jelly: [170, 40, 255], jelly_every_s: 28, seed: 61 };
function sea(t, p) {
  const G = geo(p), first = p.string === 2 ? N : 0;
  const out = G.map(([, a, , , z], i) => {
    const id = first + i, s = p.seed * 1000 + id * 5;
    // Breathing: each bulb its own slow pace and shade, a swell rolling up.
    const pace = 0.12 + 0.25 * h01(s), breath = 0.3 + 0.7 * noise(s + 1, pace * t);
    const swell = 0.7 + 0.3 * Math.sin(0.35 * z - 0.6 * t + a);
    const px = lerp3(p.calm, p.teal, noise(s + 2, 0.07 * t)).map(v => v * breath * swell);
    // Glints: a soft sparkle now and then, sometimes a double one.
    const shift = h01(s + 3) * p.glint_s;
    for (let k = Math.floor((t + shift) / p.glint_s) - 1; k <= Math.floor((t + shift) / p.glint_s); k++) {
      if (h01(s * 31 + k) > 0.6) continue;
      const age = t + shift - (k + h01(s * 37 + k)) * p.glint_s;
      let v = blink(age, 0.08, 0.35);
      if (h01(s * 41 + k) < 0.35) v += 0.7 * blink(age - 0.13, 0.05, 0.25);
      v *= 0.5 + 0.4 * h01(s * 43 + k);
      for (let c = 0; c < 3; c++) px[c] += p.spark[c] * v;
    }
    return px;
  });
  // Touches on the water, and the waves of sparks they set off.
  const travel = p.reach_leds / p.speed_leds + 3;
  for (let k = Math.floor((t - travel) / p.wave_s) - 1; k <= Math.floor(t / p.wave_s); k++) {
    const r = Random(p.seed * 47 + k), touches = [];
    const a0 = r.uniform(0, TAU), z0 = ZTOP * (1 - Math.sqrt(r.uniform(0.02, 0.9)));
    touches.push({ at: (k + r.uniform(0, 0.7)) * p.wave_s, C: onSurface(a0, z0), size: r.uniform(0.7, 1.1) });
    if (r.random() < 0.4) {
      const last = touches[0];
      touches.push({ at: last.at + r.uniform(0.3, 0.9), C: onSurface(a0 + r.uniform(-0.8, 0.8), clamp(z0 + r.uniform(-5, 5), 1, ZTOP - 2)), size: 0.6 });
    }
    touches.forEach((W, w) => {
      if (t < W.at || t > W.at + travel) return;
      const reach = p.reach_leds * W.size;
      G.forEach((L, i) => {
        const d = dist3(L, W.C);
        if (d > reach) return;
        const s = p.seed * 1000 + (first + i) * 5 + k * 7 + w;
        const age = t - (W.at + d / p.speed_leds + 0.2 * h01(s));
        if (age < 0) return;
        const strength = (1 - d / reach) ** 0.7 * (0.45 + 0.55 * h01(s + 1));
        let flash = blink(age, 0.04, 0.12);
        if (h01(s + 2) < 0.4) flash += 0.8 * blink(age - 0.11, 0.03, 0.1);
        const after = 0.5 * Math.exp(-age / 1.4), px = out[i];
        for (let c = 0; c < 3; c++) px[c] += strength * (lerp3(p.spark, p.white, 0.6)[c] * flash + lerp3(p.teal, p.spark, 0.5)[c] * after);
      });
    });
  }
  // The jellyfish.
  const life = 14, j = Math.floor(t / p.jelly_every_s), age = t - j * p.jelly_every_s, r = Random(p.seed * 59 + j);
  if (age < life && r.random() < 0.85) {
    const u = age / life, show = smooth(clamp(age / 2, 0, 1)) * smooth(clamp((life - age) / 2, 0, 1));
    const z = ZTOP * (0.12 + 0.65 * u), a = r.uniform(0, TAU) + 0.3 * Math.sin(0.4 * age);
    const C = onSurface(a, z), beat = Math.sin(TAU * age / 1.6), size = 2.3 + 0.7 * beat;
    const tick = Math.floor(t * 8);
    G.forEach((L, i) => {
      const d = dist3(L, C);
      let v = 0;
      if (d < size + 3) v = Math.exp(-0.5 * ((d - size) / 0.8) ** 2) * (0.8 + 0.3 * -beat) + 0.3 * Math.exp(-0.5 * (d / size) ** 2);
      // Tentacles: sparkles trailing below the bell.
      const below = C[2] - L[4], side = turnBy(L[1], a) * Math.max(radiusAt(L[4]), 0.8);
      if (below > size * 0.6 && below < size + 7 && Math.abs(side) < 1.8 && h01((first + i) * 13 + tick) > 0.6)
        v += 0.45 * (1 - (below - size) / 7);
      for (let c = 0; c < 3; c++) out[i][c] += p.jelly[c] * v * show;
    });
  }
  return settle(out);
}

export default {
  id: 'sea',
  defaults: SEA,
  colors: sea,
  second: onSecond,
};
