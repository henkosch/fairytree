/* The first version of starforge: the same meetings, but along the wire, for a
 * tree of which nobody knows where its LEDs are.
 */
import { canvas, finish } from '../lib/light.js';
import { repeat, spot, wire } from '../lib/wire.js';
import {
  FLASH, HEAD, RINGS, SPARK, STARFORGE, flash, opened, pairsAt, racing, ringLight, sparksOf, tail,
} from './starforge.js';

export default {
  id: 'starforge',
  mood: 'party',
  defaults: STARFORGE,
  colors(time, settings) {
    const { step, size, length } = wire(settings), picture = canvas(size, settings.sky);
    const count = Math.max(1, Math.round(length / 50));      // a pair on every 50 steps of wire
    for (const pair of pairsAt(count, time, settings)) {
      const meeting = length / count * (pair.number + 0.5) + pair.chance.uniform(-6, 6);
      const paint = (aside, width, colour, strength) => spot(picture, step, meeting + aside, width, colour, strength);
      paintRace(paint, pair, settings);
      paint(0, 2.1, FLASH, flash(pair.since));
      paintRings(paint, pair.since);
      for (const { aside, light } of sparksOf(pair)) paint(22 * aside, 0.6, SPARK, light);
    }
    return repeat(settings, finish(picture));
  },
};

// `paint(aside, width, colour, strength)` puts a light so many steps of wire beside the meeting.
function paintRace(paint, pair, { colour_1: left, colour_2: right }) {
  const { apart, strength } = racing(pair);
  for (const [side, colour] of [[-1, left], [1, right]]) {
    for (let k = 0; k < 11; k++) paint(side * (apart + k), 1.15, colour, strength * tail(k));
    paint(side * apart, 0.85, HEAD, strength);
  }
}
/** Along the wire a ring is two lights that run apart. */
function paintRings(paint, since) {
  RINGS.forEach((colour, k) => {
    const away = (28 - 7 * k) * opened(since), width = 1.22 - 0.2 * k;
    for (const side of [-1, 1]) paint(side * away, width, colour, ringLight(since));
  });
}
