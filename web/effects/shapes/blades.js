/* Blades of light sweep through the tree from every side, one after the other,
 * and each leaves a fading glow behind it. Never a dark moment.
 */
import {
  REACH, Random, TAU, ZTOP, addTo, bell, blank, decay, placesOf, recent, rise, settle, tilted,
} from '../helpers.js';
import { BRIGHTS } from '../lib/colour.js';
import { fromMiddle } from '../lib/tree.js';

export default {
  id: 'blades',
  mood: 'party',
  defaults: {
    every_s: 1.6,                     // from one blade to the next
    cross_s: 4.5,                     // how long one takes through the tree
    width_leds: 1.3,
    trail: 0.35, trail_leds: 5,       // the glow behind it: how bright, how long
    seed: 8,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    for (const number of recent(time, settings.every_s, settings.cross_s + FADES_S)) {
      const age = time - number * settings.every_s;
      if (age >= 0 && age <= settings.cross_s + FADES_S) paintBlade(picture, places, number, age, settings);
    }
    return settle(picture);
  },
};

/** The glow is still there for so long after the blade has left the tree. */
const FADES_S = 1.5;
function paintBlade(picture, places, number, age, settings) {
  const chance = Random(settings.seed * 17 + number), ahead = direction(chance);
  const reach = halfWidth(ahead), front = -reach + 2 * reach * age / settings.cross_s;
  const colour = chance.choice(BRIGHTS), strength = 1 - rise(age, settings.cross_s, settings.cross_s + FADES_S);
  places.forEach((place, index) => {
    const behind = front - fromMiddle(place, ahead);                     // below 0: it is not here yet
    const glow = settings.trail * decay(behind, settings.trail_leds);
    addTo(picture[index], colour, strength * (bell(behind, settings.width_leds) + glow));
  });
}
/** Where a blade flies: a third of them level, up or down, the rest upright or leaning. */
function direction(chance) {
  const tilt = chance.random() < 0.33 ? 0 : chance.uniform(0.35, 1) * Math.PI / 2;
  const { n } = tilted(tilt, chance.uniform(0, TAU));
  return chance.random() < 0.5 ? { x: -n.x, y: -n.y, z: -n.z } : n;
}
/** How far the tree reaches from its middle in a direction, and a little more. */
const halfWidth = ({ x, y, z }) => Math.hypot(x, y) * REACH + Math.abs(z) * ZTOP / 2 + 2;
