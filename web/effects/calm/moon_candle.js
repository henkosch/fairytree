/* The moon walks round the tree; candlelight warms the side it has left. */
import { TAU, addTo, alive, paintBy, shade } from '../helpers.js';

export default {
  id: 'moon_candle',
  mood: 'calm',
  defaults: {
    round_s: 12,                      // the moon's way round the tree
    moon: [90, 135, 255],
    candle: [255, 95, 10],
    shade: [2, 0, 7],                 // between the two
    seed: 811,
  },
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const facing = towardsMoon(height, angle, time, settings);
      const light = shade(settings.moon, facing ** 6);
      addTo(light, GLARE, 0.55 * facing ** 30);
      addTo(light, settings.candle, (1 - facing) ** 6);

      const colour = [...settings.shade];
      addTo(colour, light, alive(time, settings, number));
      return colour;
    });
  },
};

/** The very middle of the moon's side is nearly white. */
const GLARE = [235, 240, 255];

const LEAN = 2.2;                     // the light falls aslant: so far round between the foot and the tip, as an angle
/** How far a place looks towards the moon: 1 right under it, 0 on the other side of the tree. */
function towardsMoon(height, angle, time, { round_s }) {
  const moon = TAU * time / round_s - LEAN * (height - 0.5);
  return 0.5 + 0.5 * Math.cos(angle - moon);
}
