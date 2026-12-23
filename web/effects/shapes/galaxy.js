/* A spiral galaxy turns inside the tree, tilted, its axis slowly wobbling: a
 * bright core, blue arms edged with pink dust, and stars here and there.
 */
import { TAU, ZTOP, addTo, bell, chanceOf, decay, placesOf, settle, tilted } from '../helpers.js';
import { fromMiddle } from '../lib/tree.js';

export default {
  id: 'galaxy',
  mood: 'calm',
  defaults: {
    spin_s: 16, wobble_s: 45,         // one turn of the arms, and one of the axis
    tilt_deg: 40,
    arms: 2,
    twist: 0.5,                       // how much the arms are wound up
    thick_leds: 1.8,
    core: [255, 190, 110], arm: [40, 90, 255], dust: [255, 20, 150], stars: [200, 210, 255],
    seed: 5,
  },
  colors(time, settings) {
    const disk = tilted(settings.tilt_deg / 360 * TAU, TAU * time / settings.wobble_s);
    return settle(placesOf(settings).map((place, index) => {
      const colour = galaxy(place, disk, time, settings);
      if (isStar(index, settings)) addTo(colour, settings.stars, 0.15 + 0.15 * Math.sin(1.7 * time + index));
      return colour;
    }));
  },
};

const SIZE = 0.4 * ZTOP;              // the galaxy gets dim towards its edge: a third so far from its middle
/** What an LED shows of it. The disk has an axis and two directions in it. */
function galaxy(place, { n: axis, e1, e2 }, time, settings) {
  const x = fromMiddle(place, e1), y = fromMiddle(place, e2), above = fromMiddle(place, axis);
  const away = Math.hypot(x, y), thick = settings.thick_leds * (1 + 2 * decay(away, 3));    // thicker in the middle
  const disk = decay(away, SIZE) * bell(above, thick);
  const spun = Math.atan2(y, x) - TAU * time / settings.spin_s;
  const fromArm = settings.arms * spun - settings.twist * away;                             // as an angle, 0 on an arm
  const colour = [0, 0, 0];
  addTo(colour, settings.arm, disk * (0.5 + 0.5 * Math.cos(fromArm)) ** 3);
  addTo(colour, settings.dust, disk * (0.5 + 0.5 * Math.cos(fromArm - 0.9)) ** 6);          // on one side of the arm
  addTo(colour, settings.core, 1.6 * Math.exp(-(away ** 2 + 2 * above ** 2) / 9));
  return colour;
}
/** Seven LEDs in a hundred are stars. */
const isStar = (index, { seed, string }) => chanceOf(seed * 1000 + index + 400 * string) > 0.93;
