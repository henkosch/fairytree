/* Honey light rises through the tree in long, slow swells over cinnamon. */
import { TAU, addTo, alive, paintBy, shade } from '../helpers.js';
import { crests } from '../lib/curves.js';

export default {
  id: 'honey',
  mood: 'calm',
  defaults: {
    swell_s: 8,                       // from one swell to the next
    cinnamon: [120, 10, 0],           // always there, darkly
    honey: [255, 105, 10],            // the swell
    cream: [255, 195, 115],           // the crest of the swell
    seed: 855,
  },
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const light = swell(height, angle, time, settings);
      const colour = shade(settings.cinnamon, 0.13 + 0.6 * light);
      addTo(colour, settings.honey, 0.9 * light);
      addTo(colour, settings.cream, 0.45 * light ** 5);
      return shade(colour, alive(time, settings, number));
    });
  },
};

/** How high the honey stands at a place, 0 to 1. There is a little more than one swell on the tree, and it tilts. */
function swell(height, angle, time, { swell_s }) {
  const tilt = 0.13 * Math.sin(angle + 0.5 * time);
  return crests(Math.cos(TAU * (1.35 * height + tilt - time / swell_s)), 3.5);
}
