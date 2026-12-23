/* The last embers of the fire: a breath of air wanders over them. */
import { addTo, awake, byNight, glimmer, noise3, rise, shade, slow } from '../helpers.js';
import { sleepy } from '../lib/dim.js';

export default {
  id: 'embers',
  mood: 'night',
  defaults: {
    ember: [26, 1, 0],
    glow: [62, 9, 0],                 // where the air touches them
    spark: [70, 24, 2],
    seed: 1111,
  },
  colors(time, settings) {
    return byNight(settings, (place, number) => {
      const colour = shade(settings.ember, sleepy(time, settings, number));
      const fanned = airAt(place, time, settings) * awake(time, settings, number);
      addTo(colour, settings.glow, fanned * (0.4 + 0.6 * slow(time, settings, number, 2.5)));
      addTo(colour, settings.spark, glimmer(time, settings, number, 5, 0.8));
      return colour;
    });
  },
};

/** The breath of air, 0 to 1: clouds that drift sideways and up. */
function airAt({ x, y, z }, time, { seed }) {
  return rise(noise3(seed, 0.2 * x + 0.12 * time, 0.2 * y, 0.16 * z - 0.09 * time), 0.45, 0.8);
}
