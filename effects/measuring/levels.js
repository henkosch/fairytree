/* Finds the dimmest value each colour of the LEDs can still show: from the
 * controller up, blocks of 15 LEDs (fewer on a short string) at rising values
 * of one colour, each beginning with a grey LED.
 */
import { blank, clamp, mod } from '../helpers.js';
import { finish } from '../engine/lib/light.js';

export default {
  id: 'levels',
  measuring: true,
  defaults: {
    values: [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20],
    step_s: 10,                       // so long each of the CHANNELS is shown
    marker: [40, 40, 40],             // the grey LEDs
  },
  colors(time, settings) {
    const { values, step_s, marker } = settings, picture = blank(settings, [0, 0, 0]);
    const channel = CHANNELS[mod(Math.floor(time / step_s), CHANNELS.length)];
    const size = clamp(Math.floor(picture.length / values.length), 2, 16);
    return finish(picture.map((dark, index) => {
      const block = Math.floor(index / size);
      if (block >= values.length) return dark;
      return index % size === 0 ? marker : channel.map(part => part * values[block]);
    }));
  },
};

/** Red, green, blue, then all three. */
const CHANNELS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1]];
