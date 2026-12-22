import { TAU } from '../lib/math.js';
import { onSecond } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { alive } from '../lib/time.js';

// The moon walks round the tree; candlelight warms the side it has left.
const MOONCANDLE = { round_s: 12, moon: [90, 135, 255], candle: [255, 95, 10], shade: [2, 0, 7], seed: 811 };
function moonCandle(t, p) {
  return paintBy(p, (h, a, L, id) => {
    const side = 0.5 + 0.5 * Math.cos(a - TAU * t / p.round_s + 2.2 * (h - 0.5)), px = p.shade.slice(), live = alive(t, p, id);
    addTo(px, p.moon, side ** 6 * live);
    addTo(px, [235, 240, 255], 0.55 * side ** 30 * live);
    addTo(px, p.candle, (1 - side) ** 6 * live);
    return px;
  });
}

export default {
  id: 'moon_candle',
  mood: 'calm',
  defaults: MOONCANDLE,
  colors: moonCandle,
  second: onSecond,
};
