import { clamp, smooth, dist3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { geo, onSurface, bulbId } from '../lib/tree.js';
import { blank, glow, settle, blink, glints } from '../lib/light.js';
import { happenings } from '../lib/time.js';

// Comets crash into the tree: one streaks in from above, strikes with a
// double flash, and a ring of fire spreads from there, leaving embers.
const IMPACT = { sky: [0, 0, 8], tail: [255, 110, 0], hot: [255, 230, 170], every_s: 3.5, speed_leds: 7, seed: 191 };
function impact(t, p) {
  const G = geo(p), out = blank(p, p.sky), fall = 0.7;
  for (const w of happenings(t, p.every_s, p.seed, fall + 6)) {
    const age = t - w.at, r = Random(Math.round(w.at * 1000));
    const da = (r.random() < 0.5 ? -1 : 1) * r.uniform(0.8, 1.4), dz = r.uniform(6, 10);
    if (age < fall) {
      const u = age / fall, path = v => onSurface(w.angle + da * (1 - v), w.point.z + dz * (1 - v), 0.2);
      for (let j = 8; j >= 1; j--) if (u - 0.05 * j > 0) glow(out, G, path(u - 0.05 * j), 0.7, p.tail, 0.7 * (1 - j / 9));
      glow(out, G, path(u), 0.8, p.hot, 1.3);
      continue;
    }
    const since = age - fall;
    // One front: it bursts out, slows to the ring's pace and only ever grows.
    // The double flash fills what is behind it and dims in place; a ball of
    // light fading on its own would look like the front stepping back.
    const front = 3 * (1 - Math.exp(-since / 0.07)) + p.speed_leds * since;
    const flash = 1.6 * Math.exp(-since / 0.15) + 1.1 * blink(since - 0.13, 0.02, 0.08);
    G.forEach((L, i) => {
      const e = dist3(L, w.point) - front;
      const filled = flash * (1 - smooth(clamp((e + 1) / 2, 0, 1)));
      const ring = w.size * Math.exp(-0.5 * (e / 1.1) ** 2) * Math.exp(-since / 2.2);
      const behind = e < 0 ? 0.35 * w.size * Math.exp(e / (0.8 * p.speed_leds)) * Math.exp(-since / 2.5) : 0;
      const ember = behind > 0.02 ? 2 * behind * glints(t, p.seed * 1000 + bulbId(p, i) * 5, 0.4, 0.5) : 0;
      for (let c = 0; c < 3; c++) out[i][c] += p.tail[c] * (ring + behind) + p.hot[c] * (0.6 * ring + ember + filled);
    });
  }
  return settle(out);
}

export default {
  id: 'comets_impact',
  mood: 'party',
  flashes: true,
  defaults: IMPACT,
  colors: impact,
};
