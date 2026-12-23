/* Candles in a draughty room: now and then a gust comes in somewhere and passes
 * through the tree. The flames flare as it arrives, bow and gutter as it goes
 * by, then slowly stand up again.
 */
import { bell, decay, distance, happenings, noise, placesOf } from '../helpers.js';
import { CANDLES, candlelight, candles, forString } from './candles.js';

export default {
  id: 'candles_drafty',
  mood: 'calm',
  defaults: {
    ...CANDLES,
    draft_s: 9,                       // a draught can be felt longer, and as often a gust comes
    speed_leds: 5,                    // how fast a gust is
    gust_seed: 151,
  },
  forString,
  colors(time, settings) {
    const gusts = happenings(time, { every: settings.draft_s, lasts: 9, seed: settings.gust_seed });
    const places = placesOf(settings);
    return candles(places, time, settings).map((colour, index) => {
      let strength = 1;
      for (const gust of gusts) strength *= inGust(places[index], index, gust, time, settings);
      return candlelight(colour, Math.min(Math.max(strength, 0.05), 255 / Math.max(colour[0], 1)));
    });
  },
};

/** What a gust makes of the light at a place: 1 is as it was. It gets weaker on its way. */
function inGust(place, index, { number, age, point, size }, time, { speed_leds: speed }) {
  const away = distance(place, point), strength = size * decay(away, 22);
  const behind = speed * age - away;                         // below 0: it is not here yet
  if (behind < 0) return 1 + 0.3 * strength * bell(behind + 1, 0.8);
  const guttering = 0.6 + 0.5 * (noise(1000 * number + index, 14 * time) - 0.5);
  return 1 - strength * decay(behind / speed, 0.7) * guttering;
}
