import { mod, clamp, smooth, lerp3, dist3 } from '../lib/math.js';
import { h01, noise, noise3, fbm3 } from '../lib/random.js';
import { geo, onSecond, bulbId } from '../lib/tree.js';
import { settle, glints } from '../lib/light.js';
import { happenings } from '../lib/time.js';

// Magic smoke: slow coloured wisps curl up and around the tree, shading
// from violet to teal to rose, with faint sparkles caught inside.
const SMOKE = { rise: 0.5, curl: 0.15, colour_1: [120, 0, 255], colour_2: [0, 170, 200], colour_3: [255, 0, 120], seed: 103 };
function smoke(t, p) {
  const G = geo(p);
  return settle(G.map(([, , x, y, z], i) => {
    const s = p.seed * 1000 + bulbId(p, i) * 5, turn = p.curl * z + 0.2 * t, c = Math.cos(turn), sn = Math.sin(turn);
    const field = fbm3(p.seed, 0.22 * (c * x - sn * y), 0.22 * (sn * x + c * y), 0.14 * z - 0.3 * p.rise * t);
    const wisp = smooth(clamp((field - 0.5) / 0.12, 0, 1));
    const hue = noise3(p.seed + 5, 0.08 * x, 0.08 * y, 0.06 * z - 0.05 * t);
    const tint = hue < 0.5 ? lerp3(p.colour_1, p.colour_2, smooth(clamp((hue - 0.3) / 0.2, 0, 1))) : lerp3(p.colour_2, p.colour_3, smooth(clamp((hue - 0.5) / 0.2, 0, 1)));
    const breath = 0.6 + 0.4 * noise(s, 0.6 * t);
    const spark = wisp * glints(t, s, 2.2, 0.3, 0.03, 0.2);
    return tint.map(v => v * wisp * wisp * breath + 200 * spark);
  }));
}

// Puffs of magic smoke: now and then one bursts out from a point of the
// dark tree, billows out and up, curls and fades, glittering inside.
const SMOKE_PUFF = { ...SMOKE, every_s: 3, grow_leds: 8, life_s: 5, puff_seed: 181 };
const PUFF_TINTS = [[120, 0, 255], [0, 170, 200], [255, 0, 120], [60, 0, 255], [0, 200, 140]];
function smokePuff(t, p) {
  const G = geo(p), puffs = happenings(t, p.every_s, p.puff_seed, p.life_s);
  return settle(G.map((L, i) => {
    const [, , x, y, z] = L, s = p.seed * 1000 + bulbId(p, i) * 5, out = [0, 0, 0];
    for (const w of puffs) {
      const age = t - w.at, R = p.grow_leds * w.size * (1 - Math.exp(-age / 1.1));
      const d = dist3(L, [w.P[0], w.P[1], w.P[2] + 1.2 * age]);
      if (d > R + 2.5) continue;
      const key = Math.round(w.at * 100), tint = PUFF_TINTS[Math.floor(h01(key) * PUFF_TINTS.length)];
      const wisp = smooth(clamp((fbm3(p.seed + mod(key, 97), 0.3 * x, 0.3 * y, 0.25 * z - 0.4 * age) - 0.35) / 0.2, 0, 1));
      // Fades in fast and out slowly: gone to nothing by the end of its life.
      const fade = smooth(clamp(age / 0.3, 0, 1)) * smooth(clamp((p.life_s - age) / (0.4 * p.life_s), 0, 1));
      const density = (1 - smooth(clamp(d / Math.max(R, 0.5), 0, 1)) ** 2) * Math.exp(-age / (0.45 * p.life_s)) * fade;
      const rim = 0.6 * Math.exp(-0.5 * ((d - R) / 0.9) ** 2) * Math.exp(-age / 1.2) * fade;
      const sparkle = 0.6 * density * glints(t, s + key, 1.2, 0.35, 0.03, 0.15);
      for (let c = 0; c < 3; c++) out[c] += tint[c] * (2.4 * wisp * density + rim) + 230 * sparkle;
    }
    return out;
  }));
}

export default [{
  id: 'smoke',
  defaults: SMOKE,
  colors: smoke,
  second: onSecond,
}, {
  id: 'smoke_puff',
  defaults: SMOKE_PUFF,
  colors: smokePuff,
  second: onSecond,
}];
