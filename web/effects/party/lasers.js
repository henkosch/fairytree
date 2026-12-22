import { TAU, mod, clamp, smooth, turnBy } from '../lib/math.js';
import { radiusAt, wide } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { pulse, beatAt } from '../lib/time.js';

// Laser blades snap round the tree in opposite directions, a step on every
// beat, and flare white where they cross.
const LASERS = { bpm: 112, one: [0, 215, 255], two: [255, 0, 130], width_leds: 0.7, seed: 933 };
function lasers(t, p) {
  const b = beatAt(t, p), n = Math.floor(b), x = b - n;
  const eased = smooth(clamp(x / 0.75, 0, 1)), pace = x < 0.75 ? 4 * (x / 0.75) * (1 - x / 0.75) : 0;
  // Now and then a double step; both strings and every frame agree on where they are.
  const phrase = Math.floor(n / 8), inPhrase = n - 8 * phrase, step = TAU / 8;
  const walked = k => 10 * Math.floor(k / 8) + Math.min(mod(k, 8), 6) + 2 * Math.max(0, mod(k, 8) - 6);
  const go = step * (walked(n) + (walked(n + 1) - walked(n)) * eased), fast = pace * (inPhrase >= 6 ? 1.6 : 1);
  const lean = 1.5 * Math.sin(0.33 * t), punch = 0.75 + 0.45 * pulse(b, 2.5), width = wide(p.width_leds);
  return paintBy(p, (h, a, L) => {
    const round = Math.max(radiusAt(L[4]), 2.2), px = [0, 0, 5];
    const blade = (where, dir) => {
      let w = 0;
      for (let k = 0; k < 2; k++) {
        const d = turnBy(a, where + k * Math.PI) * round, behind = -d * dir;
        w += Math.exp(-0.5 * (d / width) ** 2) + (behind > 0 ? 0.4 * fast * Math.exp(-behind / 2) * (1 - Math.exp(-behind)) : 0);
      }
      return Math.min(1.2, w);
    };
    const one = blade(go + lean * (h - 0.5), 1), two = blade(-go + 0.6 - lean * (h - 0.5), -1);
    addTo(px, p.one, one * punch); addTo(px, p.two, two * punch);
    addTo(px, [255, 255, 255], 0.9 * smooth(clamp(one * two * 1.6, 0, 1)));
    return px;
  });
}

export default {
  id: 'lasers',
  mood: 'party',
  flashes: true,
  defaults: LASERS,
  colors: lasers,
};
