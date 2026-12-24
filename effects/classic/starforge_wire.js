/* The first version of starforge: the same meetings, but along the wire, for a
 * tree of which nobody knows where its LEDs are.
 */
import { addTo, bell, blank, mod, rgb, wireOf } from '../helpers.js';
import {
  FLASH, HEAD, RINGS, SPARK, STARFORGE, flash, opened, pairsAt, racing, ringLight, sparksOf, tail,
} from './starforge.js';

export default {
  id: 'starforge',
  mood: 'party',
  defaults: STARFORGE,
  colors(time, settings) {
    const picture = blank(settings, settings.sky), wire = wireOf(settings);
    for (const pair of pairsAt(4, time, settings)) {         // one on every 50 of 200 LEDs
      const meeting = 50 * (pair.number + 0.5) + pair.chance.uniform(-6, 6);
      const paint = (aside, width, colour, strength) =>
        paintSpot(picture, wire, meeting + aside, width, colour, strength);
      paintRace(paint, pair, settings);
      paint(0, 2.1, FLASH, flash(pair.since));
      paintRings(paint, pair.since);
      for (const { aside, light } of sparksOf(pair)) paint(22 * aside, 0.6, SPARK, light);
    }
    return picture.map(colour => rgb(...colour));
  },
};

/** A soft light on the wire. The picture is made for 200 LEDs; on more of them it begins again. */
function paintSpot(picture, wire, at, width, colour, strength) {
  if (strength <= 0) return;
  wire.forEach((way, index) => {
    const away = mod(way - at + 100, 200) - 100;
    if (Math.abs(away) < 4 * width) addTo(picture[index], colour, strength * bell(away, width));
  });
}
// `paint(aside, width, colour, strength)` puts a light so many LED spacings beside the meeting.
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
