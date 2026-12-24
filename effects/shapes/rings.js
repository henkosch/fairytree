/* Coloured discs of light open on the tree, a bright rim spreading out, and fade
 * as new ones keep opening. Where they overlap the colours mix.
 */
import { BRIGHTS, addTo, bell, blank, distance, placesOf, recent, rise, settle, somewhere } from '../helpers.js';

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
    const { every_s: every, life_s: lasts, seed } = settings;
    for (const { age, chance } of recent(time, { every, lasts, seed: seed * 13 })) {
      paintDisc(picture, places, age / lasts, chance, settings);
    }
    return settle(picture);
  },
};

/** One disc, when a `share` of its life is over: it opens quickly, then slower and slower. */
function paintDisc(picture, places, share, chance, settings) {
  const { point } = somewhere(chance, 0.7, 24.4), colour = chance.choice(BRIGHTS);
  const radius = settings.grow_leds * chance.uniform(0.6, 1.3) * (1 - (1 - share) ** 2.5);
  const strength = (1 - share) ** 1.5 * rise(share * settings.life_s, 0, 0.15);
  places.forEach((place, index) => {
    const away = distance(place, point);
    if (away > radius + 3) return;
    const rim = bell(away - radius, settings.rim_leds);
    // Brighter towards the rim, from which it takes over: beginning at once it would be a jump.
    const inside = away < radius ? settings.fill * (0.4 + 0.6 * away / radius) * (1 - rim) : 0;
    addTo(picture[index], colour, strength * (rim + inside));
  });
}
