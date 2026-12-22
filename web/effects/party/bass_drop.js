import { TAU, mod, clamp, smooth, lerp3, dist3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, geo, onSecond, onSurface } from '../lib/tree.js';
import { blank, settle, paintBy, addTo } from '../lib/light.js';
import { beatAt } from '../lib/time.js';

// The bass drop: rings climb faster and faster, one beat of darkness, a
// white-gold burst, then a shock wave on every beat.
const BASSDROP = { bpm: 122, build: [90, 10, 255], hot: [255, 0, 95], cold: [0, 190, 255], burst: [255, 205, 120], seed: 922 };
function bassDrop(t, p) {
  const b = mod(beatAt(t, p), 32), round = Math.floor(beatAt(t, p) / 32), G = geo(p);
  if (b < 15) {
    // Ring number r has climbed as far as the integral of an ever faster pace.
    const climbed = 0.35 * b + 0.038 * b * b, tense = b / 15, fade = 1 - smooth(clamp((b - 14.6) / 0.4, 0, 1));
    return paintBy(p, h => {
      const at = mod(1.5 * h - climbed, 1), near = at < 0.5 ? at : at - 1, behind = 1 - at;
      const ring = Math.exp(-((near / 0.11) ** 2)) + 0.5 * behind * Math.exp(-behind / 0.25) * (1 - Math.exp(-behind / 0.05));
      const px = [0, 0, 0];
      addTo(px, lerp3(p.build, p.hot, tense), ring * (0.5 + 0.5 * tense) * fade);
      return px;
    });
  }
  const out = blank([3, 0, 8]);
  if (b < 16) return settle(out);
  for (let j = Math.max(16, Math.floor(b) - 3); j <= Math.floor(b); j++) {
    const age = b - j, first = j === 16, r = Random(p.seed * 1000 + round * 64 + j);
    const C = first ? [0, 0, 0.45 * ZTOP] : onSurface(r.uniform(0, TAU), ZTOP * (0.1 + 0.5 * r.random()));
    const front = (first ? 13 : 10.5) * (1 - Math.exp(-1.1 * age)) + 1.2 * age, tint = first ? p.burst : j % 2 ? p.hot : p.cold;
    const power = (first ? 1.5 : 1.1) * smooth(Math.min(1, age / 0.12)) * (1 - smooth(clamp((age - 1) / 2.6, 0, 1)));
    G.forEach((L, i) => {
      const e = dist3(L, C) - front, rim = Math.exp(-0.5 * (e / 1.2) ** 2), fill = e < 0 ? Math.exp(e / 3.2) : 0;
      addTo(out[i], tint, power * (0.75 * rim + 0.5 * fill));
      addTo(out[i], [255, 240, 225], 0.4 * power * rim * Math.exp(-1.4 * age));
    });
  }
  return settle(out);
}

export default {
  id: 'bass_drop',
  mood: 'party',
  defaults: BASSDROP,
  colors: bassDrop,
  second: onSecond,
};
