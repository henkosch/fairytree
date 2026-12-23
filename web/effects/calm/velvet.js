/* A burgundy ribbon and a gold one wind slowly up the tree. */
import { TAU, addTo, alive, paintBy, shade } from '../helpers.js';

export default {
  id: 'velvet',
  mood: 'calm',
  defaults: {
    climb_s: 14,                      // until the ribbons have turned once
    turns: 1.8,                       // how many times each goes round the tree
    ribbon_1: [200, 0, 18],           // burgundy, the wide one
    ribbon_2: [255, 125, 14],         // gold, the narrow one
    shade: [4, 0, 1],                 // between them
    seed: 822,
  },
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const beside = angle - TAU * (settings.turns * height - time / settings.climb_s);     // the first ribbon is at 0
      const light = shade(settings.ribbon_1, ribbon(beside, 4));
      addTo(light, settings.ribbon_2, ribbon(beside + Math.PI, 9));        // on the other side of the tree
      addTo(light, SHEEN, 0.5 * ribbon(beside + Math.PI, 40));

      const colour = [...settings.shade];
      addTo(colour, light, alive(time, settings, number));
      return colour;
    });
  },
};

/** A bright thread in the middle of the golden ribbon. */
const SHEEN = [255, 205, 120];

/** A soft upright ribbon: 1 in its middle, at the angle 0, 0 on the other side of the tree. The sharper, the narrower. */
const ribbon = (angle, sharpness) => Math.exp(sharpness * (Math.cos(angle) - 1));
