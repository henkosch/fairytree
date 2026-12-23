/* Every bulb swells and fades at its own pace and in its own shade, like old
 * fairy lights. With fewer bulbs, those that rest and those that are awake
 * change places over the minutes.
 */
import { chanceOf, mix, noise, rise } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { amount, colors, number, speed } from './settings.js';

export default {
  id: 'shimmer', blend: 'add', strength: 0.8,
  settings: [
    colors('#ff5c0a', '#ffa548'),
    speed(),
    amount(0.5),                                             // how many bulbs are awake
    number('contrast', 0.3, 1, 0.05, 1),
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed, { contrast } = settings;
    canvas.places.forEach((_, index) => {
      const bulb = canvas.numberOf(index), light = 1 - contrast * (1 - swell(bulb, own, settings));
      canvas.add(index, shadeOf(bulb, settings), awake(bulb, own, settings) * light);
    });
  },
};

/** Whether a bulb is awake, 0 to 1: half of it is its own nature, half changes with the time. */
function awake(bulb, own, { amount: many, seed }) {
  const mood = noise(seed * 1000 + bulb + 5e5, own / 25 + 30 * chanceOf(13 * bulb));
  const lot = 0.5 * mood + 0.5 * chanceOf(seed * 1000 + 7 * bulb);
  return rise(lot, 0.8 - 0.9 * many, 0.95 - 0.9 * many);
}
/** How bright it is just now, 0 to 1. Some never get very bright. */
function swell(bulb, own, { seed }) {
  const pace = 1.35 * (0.7 + 0.9 * chanceOf(seed * 1000 + 3 * bulb + 1));
  const most = 0.35 + 0.65 * chanceOf(seed * 1000 + 17 * bulb);
  return most * rise(noise(seed * 1000 + bulb, own / pace + 50 * chanceOf(11 * bulb)), 0.25, 0.95);
}
/** One of the colours, with a little of the next in the list. */
function shadeOf(bulb, { colors: list, seed }) {
  const lot = list.length * chanceOf(seed * 1000 + 5 * bulb + 2), before = Math.floor(lot);
  return mix(pick(list, before), pick(list, before + 1), 0.35 * (lot - before));
}
