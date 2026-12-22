import { TAU, mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { onSecond, radiusAt } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { pulse, beatAt } from '../lib/time.js';

// A mirror ball: spots of light glide round the tree and swell on the beat;
// every eight beats a new colour climbs up through them.
const DISCO = { bpm: 116, spots: 4, row_leds: 5.4, turn_s: 9, seed: 944 };
const DISCO_TINTS = [[255, 165, 70], [70, 110, 255], [255, 30, 120], [0, 205, 190]];
function disco(t, p) {
  const b = beatAt(t, p), phrase = Math.floor(b / 8), local = b - 8 * phrase, swell = pulse(b, 1.7);
  const now = DISCO_TINTS[mod(phrase, 4)], before = DISCO_TINTS[mod(phrase - 1, 4)], back = lerp3([0, 0, 0], now, 0.02);
  return paintBy(p, (h, a, L, id) => {
    const row = L[4] / p.row_leds + 0.12 * Math.sin(0.4 * t), k = Math.floor(row), v = row - k - 0.5;
    const u = p.spots * (a / TAU - t / p.turn_s) + 0.5 * mod(k, 2), du = u - Math.floor(u) - 0.5;
    const round = Math.max(radiusAt(L[4]), 2.4), dx = du * TAU * round / p.spots, dy = v * p.row_leds;
    const size = 0.85 + 0.4 * swell, spot = Math.exp(-0.5 * (dx * dx + dy * dy) / (size * size));
    const climb = 1.4 * local / 2 - 0.2, turned = 1 - smooth(clamp((h - climb) / 0.2 + 0.5, 0, 1)), px = back.slice();
    addTo(px, lerp3(before, now, turned), spot * (0.75 + 0.55 * swell));
    addTo(px, [255, 240, 220], 0.9 * Math.exp(-0.5 * ((h - climb) / 0.07) ** 2) * (0.25 + spot) + 0.35 * swell * spot ** 3);
    return px;
  });
}

export default {
  id: 'disco',
  mood: 'party',
  defaults: DISCO,
  colors: disco,
  second: onSecond,
};
