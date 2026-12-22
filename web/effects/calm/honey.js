import { TAU } from '../lib/math.js';
import { onSecond } from '../lib/tree.js';
import { paintBy, addTo } from '../lib/light.js';
import { alive } from '../lib/time.js';

// Honey light rises through the tree in long, slow swells over cinnamon.
const HONEY = { swell_s: 8, cinnamon: [120, 10, 0], honey: [255, 105, 10], cream: [255, 195, 115], seed: 855 };
function honey(t, p) {
  return paintBy(p, (h, a, L, id) => {
    const at = 1.35 * h - t / p.swell_s + 0.13 * Math.sin(a + 0.5 * t), crest = (0.5 + 0.5 * Math.cos(TAU * at)) ** 3.5, px = [0, 0, 0], live = alive(t, p, id);
    addTo(px, p.cinnamon, (0.13 + 0.6 * crest) * live);
    addTo(px, p.honey, 0.9 * crest * live);
    addTo(px, p.cream, 0.45 * crest ** 5 * live);
    return px;
  });
}

export default {
  id: 'honey',
  mood: 'calm',
  defaults: HONEY,
  colors: honey,
  second: onSecond,
};
