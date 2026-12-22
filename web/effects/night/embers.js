import { clamp, smooth } from '../lib/math.js';
import { noise3 } from '../lib/random.js';
import { onSecond } from '../lib/tree.js';
import { addTo } from '../lib/light.js';
import { awake, slow, glimmer, byNight } from '../lib/dim.js';

// The last embers of the fire: a breath of air wanders over them.
const EMBERS = { ember: [26, 1, 0], glow: [62, 9, 0], spark: [70, 24, 2], seed: 1111 };
function embers(t, p) {
  return byNight(p, ([, , x, y, z], id) => {
    const air = smooth(clamp((noise3(p.seed, 0.2 * x + 0.12 * t, 0.2 * y, 0.16 * z - 0.09 * t) - 0.45) / 0.35, 0, 1)), px = [0, 0, 0], lit = awake(t, p, id);
    addTo(px, p.ember, lit * (0.35 + 0.65 * slow(t, p, id)));
    addTo(px, p.glow, lit * air * (0.4 + 0.6 * slow(t, p, id, 2.5)));
    addTo(px, p.spark, glimmer(t, p, id, 5, 0.8));
    return px;
  });
}

export default {
  id: 'embers',
  mood: 'night',
  defaults: EMBERS,
  colors: embers,
  second: onSecond,
};
