import { AURORA, aurora, aurora3d } from './aurora.js';
import { N, clamp, rgb, smooth } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { onSecond } from '../lib/tree.js';

const SPARKLE = { ...AURORA, spark_interval_s: 0.31, spark_min_s: 0.14, spark_max_s: 0.21, rise_s: 0.025, fade_start_s: 0.055 };
const sparkCache = new Map();
function spark(slot, interval, shortest, longest) {
  const key = slot + '|' + interval + '|' + shortest + '|' + longest;
  let v = sparkCache.get(key);
  if (!v) {
    const r = Random(77423 + slot);
    v = [r.randrange(N), slot * interval + r.uniform(0, 0.24 * (interval / 0.31)), r.uniform(shortest, longest), r.uniform(0.55, 0.9)];
    if (sparkCache.size > 512) sparkCache.clear();
    sparkCache.set(key, v);
  }
  return v;
}
function sparkle(t, p) {
  const interval = p.spark_interval_s, out = aurora(t, p);
  const current = Math.floor(t / interval);
  for (let slot = Math.floor((t - p.spark_max_s) / interval); slot <= current; slot++) {
    const [i, start, duration, strength] = spark(slot, interval, p.spark_min_s, p.spark_max_s);
    const age = t - start;
    if (!(age >= 0 && age < duration)) continue;
    // A quick rise, one frame near the peak, then a soft fade.
    const u = clamp((age - p.fade_start_s) / (duration - p.fade_start_s), 0, 1);
    const gain = Math.min(1, age / p.rise_s) * (1 - smooth(u));
    const peak = Math.max(...out[i]);
    const scale = 1 + strength * gain * (255 - peak) / Math.max(peak, 1);
    out[i] = rgb(...out[i].map(v => v * scale));
  }
  return out;
}
const STARDUST = { ...SPARKLE, spark_interval_s: 0.0775 };
// The same curtains with bulbs flaring up; each string has its own sparks.
function sparkle3d(t, p) {
  const interval = p.spark_interval_s, out = aurora3d(t, p), other = p.string === 2 ? 1 : 0;
  for (let slot = Math.floor((t - p.spark_max_s) / interval); slot <= Math.floor(t / interval); slot++) {
    const r = Random(91000 + 2 * slot + other);
    const i = r.randrange(N), start = slot * interval + r.uniform(0, 0.24 * (interval / 0.31));
    const duration = r.uniform(p.spark_min_s, p.spark_max_s), strength = r.uniform(0.55, 0.9), age = t - start;
    if (!(age >= 0 && age < duration)) continue;
    const u = clamp((age - p.fade_start_s) / (duration - p.fade_start_s), 0, 1);
    const gain = Math.min(1, age / p.rise_s) * (1 - smooth(u)), peak = Math.max(...out[i]);
    const scale = 1 + strength * gain * (255 - peak) / Math.max(peak, 1);
    out[i] = rgb(...out[i].map(c => c * scale));
  }
  return out;
}

export default [{
  id: 'aurora_sparkle',
  defaults: SPARKLE,
  colors: sparkle,
}, {
  id: 'aurora_sparkle_3d',
  defaults: SPARKLE,
  colors: sparkle3d,
  second: onSecond,
}, {
  id: 'aurora_stardust',
  defaults: STARDUST,
  colors: sparkle,
}, {
  id: 'aurora_stardust_3d',
  defaults: STARDUST,
  colors: sparkle3d,
  second: onSecond,
}];
