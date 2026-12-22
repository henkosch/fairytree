import { TAU, mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { h01 } from '../lib/random.js';
import { onSecond } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { hit, beatAt } from '../lib/time.js';

// Columns of light jump to the beat like an equalizer, with falling caps.
const EQUALIZER = { bpm: 118, columns: 7, low: [20, 30, 255], mid: [150, 10, 255], high: [255, 15, 110], cap: [255, 235, 215], seed: 911 };
function equalizer(t, p) {
  const b = beatAt(t, p), now = Math.floor(b), level = [], caps = [];
  for (let k = 0; k < p.columns; k++) {
    let v = 0.05;
    const left = [];
    for (let j = now - 7; j <= now; j++) {
      const loud = (0.3 + 0.7 * h01(p.seed + 97 * k + 1009 * j)) * (mod(j, 4) === 0 ? 1.05 : mod(j, 2) ? 0.85 : 0.65), age = b - j;
      v = Math.max(v, loud * hit(age, 1.5));
      // A cap appears where the column peaked, hangs there, sinks and fades.
      const there = smooth(clamp((age - 0.08) / 0.35, 0, 1)) * smooth(clamp((3 - age) / 1.8, 0, 1));
      if (there > 0) left.push([loud - 0.07 * Math.max(0, age - 0.5) ** 2, there * loud ** 1.5]);
    }
    level.push(v); caps.push(left);
  }
  return paintBy(p, (h, a, L) => {
    const c = p.columns * mod(a - 0.22 * t, TAU) / TAU, k = Math.floor(c), off = Math.abs(c - k - 0.5) * 2;
    const column = 1 - smooth(clamp((off - 0.5) / 0.45, 0, 1)), px = [3, 0, 9];
    const tint = h < 0.4 ? lerp3(p.low, p.mid, h / 0.4) : lerp3(p.mid, p.high, Math.min(1, (h - 0.4) / 0.4));
    addTo(px, tint, column * (1 - smooth(clamp((h - level[k]) / 0.07 + 0.5, 0, 1))) * (0.45 + 0.55 * clamp(h / Math.max(level[k], 0.1), 0, 1)));
    for (const [at, w] of caps[k]) addTo(px, p.cap, w * column * Math.exp(-(((h - at - 0.03) / 0.035) ** 2)));
    return px;
  });
}

export default {
  id: 'equalizer',
  mood: 'party',
  defaults: EQUALIZER,
  colors: equalizer,
  second: onSecond,
};
