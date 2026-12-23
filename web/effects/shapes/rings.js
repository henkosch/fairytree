/* Coloured discs of light open on the tree, a bright rim spreading out, and fade
 * as new ones keep opening. Where they overlap the colours mix.
 */
import { Random, addTo, bell, blank, distance, placesOf, recent, rise, settle, somewhere } from '../helpers.js';
import { BRIGHTS } from '../lib/colour.js';

export default {
  id: 'rings',
  mood: 'party',
  defaults: {
    every_s: 0.45, life_s: 3.2,
    grow_leds: 7,                     // how large they get, about
    rim_leds: 0.9,
    fill: 0.35,                       // how bright a disc is inside its rim
    seed: 31,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    for (const number of recent(time, settings.every_s, settings.life_s)) {
      const chance = Random(settings.seed * 13 + number);
      const share = (time - (number + chance.uniform(0, 0.8)) * settings.every_s) / settings.life_s;
      if (share >= 0 && share <= 1) paintDisc(picture, places, share, chance, settings);
    }
    return settle(picture);
  },
};

/** One disc, when a `share` of its life is over: it opens quickly, then slower and slower. */
function paintDisc(picture, places, share, chance, settings) {
  const { point } = somewhere(chance, 0.01, 0.95), colour = chance.choice(BRIGHTS);
  const radius = settings.grow_leds * chance.uniform(0.6, 1.3) * (1 - (1 - share) ** 2.5);
  const strength = (1 - share) ** 1.5 * rise(share * settings.life_s, 0, 0.15);
  places.forEach((place, index) => {
    const away = distance(place, point);
    if (away > radius + 3) return;
    const inside = away < radius ? settings.fill * (0.4 + 0.6 * away / radius) : 0;          // brighter towards the rim
    addTo(picture[index], colour, strength * (bell(away - radius, settings.rim_leds) + inside));
  });
}
