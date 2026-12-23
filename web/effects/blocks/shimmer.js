import { chanceOf, mix, noise, rise } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { amount, colors, number, speed } from './settings.js';

// Every bulb swells and fades at its own pace and in its own shade, like old
// fairy lights. With fewer bulbs, those that rest and those that are awake
// change places over the minutes.
export default {
  id: 'shimmer', blend: 'add', strength: 0.8,
  settings: [colors('#ff5c0a', '#ffa548'), speed(), amount(0.5), number('contrast', 0.3, 1, 0.05, 1)],
  paint(t, s, on) {
    const S = s.seed * 1000, T = t * s.speed;
    on.leds.forEach((_, i) => {
      const id = on.first + i, pace = 1.35 * (0.7 + 0.9 * chanceOf(S + 3 * id + 1));
      const lot = 0.5 * noise(S + id + 5e5, T / 25 + 30 * chanceOf(13 * id)) + 0.5 * chanceOf(S + 7 * id);
      const awake = rise(lot, 0.8 - 0.9 * s.amount, 0.95 - 0.9 * s.amount);
      const swell = rise(noise(S + id, T / pace + 50 * chanceOf(11 * id)), 0.25, 0.95) * (0.35 + 0.65 * chanceOf(S + 17 * id));
      // Shades between neighbours in the list, near to one of them.
      const shade = chanceOf(S + 5 * id + 2) * s.colors.length, k = Math.floor(shade);
      on.add(i, mix(pick(s.colors, k), pick(s.colors, k + 1), 0.35 * (shade - k)), awake * (1 - s.contrast * (1 - swell)));
    });
  },
};
