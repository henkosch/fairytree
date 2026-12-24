/* Blades of light sweep through the tree from every side, one after the other,
 * and each leaves a fading glow behind it. Never a dark moment.
 */
import {
  BRIGHTS, REACH, TAU, ZTOP, addTo, bell, blank, decay, fromMiddle, placesOf, recent, rise, settle, tilted,
} from '../helpers.js';

export default {
  id: 'blades',
  mood: 'party',
  defaults: {
    every_s: 1.6,                     // from one blade to the next
    cross_s: 4.5,                     // how long one takes through the tree
    width_leds: 1.3,
    afterglow: 0.35, afterglow_leds: 5,                      // the glow behind it: how bright, how long
    seed: 8,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    const { every_s: every, cross_s, seed } = settings;
    for (const { age, chance } of recent(time, { every, lasts: cross_s + FADES_S, seed: seed * 17, late: 0 })) {
      paintBlade(picture, places, age, chance, settings);
    }
    return settle(picture);
  },
};

/** The glow is still there for so long after the blade has left the tree. */
const FADES_S = 1.5;
const COMES_S = 0.4;
function paintBlade(picture, places, age, chance, settings) {
  const ahead = direction(chance);
  const reach = halfWidth(ahead), front = -reach + 2 * reach * age / settings.cross_s;
  const colour = chance.choice(BRIGHTS), { cross_s } = settings;
  // Softly at its beginning, too: a branch may stand out so far that the blade is past it at once.
  const strength = rise(age, 0, COMES_S) * (1 - rise(age, cross_s, cross_s + FADES_S));
  places.forEach((place, index) => {
    const behind = front - fromMiddle(place, ahead);                     // below 0: it is not here yet
    const blade = bell(behind, settings.width_leds);
    // It takes over from the blade: beginning at once it would be a jump, and where two blades meet the colours tremble.
    const glow = settings.afterglow * decay(behind, settings.afterglow_leds) * (1 - blade);
    addTo(picture[index], colour, strength * (blade + glow));
  });
}
/** Where a blade flies: a third of them level, up or down, the rest upright or leaning. */
function direction(chance) {
  const tilt = chance.random() < 0.33 ? 0 : chance.uniform(0.35, 1) * Math.PI / 2;
  const { axis } = tilted(tilt, chance.uniform(0, TAU));
  return chance.random() < 0.5 ? { x: -axis.x, y: -axis.y, z: -axis.z } : axis;
}
/** How far the tree reaches from its middle in a direction, and a little more. */
const halfWidth = ({ x, y, z }) => Math.hypot(x, y) * REACH + Math.abs(z) * ZTOP / 2 + 2;
