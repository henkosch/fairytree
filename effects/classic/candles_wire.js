/* The first version of the candles: the light of a flame falls on its neighbours
 * along the wire, for a tree of which nobody knows where its LEDs are.
 */
import { addTo, bell, decay, settle, wireOf } from '../helpers.js';
import { CANDLES, candlesAt } from './candles.js';

export default {
  id: 'candles',
  mood: 'calm',
  defaults: CANDLES,
  colors(time, settings) {
    const wire = wireOf(settings), candles = candlesAt(time, settings);
    return settle(wire.map(way => {
      const colour = [...settings.night];
      for (const { led, sways, height, wax } of candles) {
        const away = Math.abs(way - wire[led] - sways);
        addTo(colour, wax, height * bell(away, 0.6));
        addTo(colour, settings.halo, height ** 2 * decay(away, settings.halo_leds));
      }
      return colour;
    }));
  },
};
