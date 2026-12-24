/* A burgundy ribbon and a gold one wind slowly up the tree. */
import { TAU, addTo, alive, crests, paintBy, shade } from '../helpers.js';

export default {
  id: 'velvet',
  mood: 'calm',
  defaults: {
    climb_s: 14,                      // until the ribbons have turned once
    turns: 1.8,                       // how many times each goes round the tree
    ribbon_1: [200, 0, 18],           // burgundy, the wide one
    ribbon_2: [255, 125, 14],         // gold, the narrow one
    dark: [4, 0, 1],                  // between them
    seed: 822,
  },
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      // 1 in the middle of the first ribbon, -1 in that of the second, on the other side of the tree.
      const wave = Math.cos(angle - TAU * (settings.turns * height - time / settings.climb_s));
      const light = shade(settings.ribbon_1, crests(wave, 7));
      addTo(light, settings.ribbon_2, crests(-wave, 17));
      addTo(light, SHEEN, 0.5 * crests(-wave, 80));

      const colour = [...settings.dark];
      addTo(colour, light, alive(time, settings, number));
      return colour;
    });
  },
};

/** A bright thread in the middle of the golden ribbon. */
const SHEEN = [255, 205, 120];
