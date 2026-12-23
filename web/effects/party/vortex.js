/* A whirlwind winds itself tighter and faster, is sucked up into the tip, and
 * bursts down over the tree as sparkling dust.
 */
import {
  TAU, ZTOP, addTo, bell, clamp, cycle, decay, distance, glints, mix, onTrunk, paintBy, placesOf, rise, settle,
} from '../helpers.js';
import { ownNumber } from '../lib/tree.js';

export default {
  id: 'vortex',
  mood: 'party',
  defaults: {
    cycle_s: 18, spin_s: 12.5,        // from whirlwind to whirlwind, and how long each one turns
    arms: 2,
    arm_1: [0, 215, 160], arm_2: [15, 35, 255],              // an arm goes from the first to the second
    flash: [225, 255, 245],           // a bright line in each arm, the burst and the glitter
    seed: 955,
  },
  colors(time, settings) {
    const { age } = cycle(time, settings.cycle_s), sinceBurst = age - settings.spin_s;
    return sinceBurst < 0 ? whirlwind(age, settings) : dust(sinceBurst, time, settings);
  },
};

// ------------------------------------------------------------------------- it winds itself up
const DRAINS_S = 1.3;                 // so long before the burst it begins to be sucked up
function whirlwind(age, settings) {
  const share = age / settings.spin_s;                       // of the time until it bursts
  const spun = TAU * (0.12 * age + 0.24 * age * share ** 2), twist = TAU * (0.7 + 1.3 * share ** 2);
  const come = rise(age, 0, 1.5), drained = rise(age, settings.spin_s - DRAINS_S, settings.spin_s);
  return paintBy(settings, (height, angle) => {
    const across = settings.arms * (angle - spun + twist * height);                  // 0 in the middle of an arm
    const strength = come * rise(height, 1.15 * drained - 0.15, 1.15 * drained);     // empty from below
    const arm = crest(across, 2 + 2 * share), line = crest(across - 0.35, 16);
    const goesUp = drained * bell(height - 1.1 * drained, 0.12 * Math.SQRT1_2);      // what is being sucked up
    const armColour = mix(settings.arm_2, settings.arm_1, 0.5 + 0.5 * Math.cos(across + 0.9));
    const colour = [0, 0, 5];
    addTo(colour, armColour, strength * (0.55 + 0.5 * share) * arm);
    addTo(colour, settings.flash, strength * (0.25 + 0.6 * share) * line);
    addTo(colour, settings.flash, 1.2 * goesUp);
    return colour;
  });
}
/** A wave round the tree that is 1 at angle 0 and falls to both sides, the sharper the sooner. */
const crest = (angle, sharpness) => Math.exp(sharpness * (Math.cos(angle) - 1));

// ----------------------------------------------------------------------- it bursts into dust
const DUST_PACE = 11;                 // LED spacings a second
function dust(age, time, settings) {
  const fade = 1 - rise(age, 3.4, 5.4);
  return settle(placesOf(settings).map((place, index) => {
    const behind = DUST_PACE * age - distance(place, onTrunk(ZTOP)), since = behind / DUST_PACE;
    const colour = [0, 0, 5];
    addTo(colour, settings.flash, 1.3 * bell(behind, 1.5) * decay(age, 3));
    if (behind <= 0) return colour;                          // it is not here yet
    const glitter = glints(time, ownNumber(settings, index), 0.8, 0.6, 0.05, 0.16);
    addTo(colour, mix(settings.arm_1, settings.arm_2, clamp(since / 2, 0, 1)), 0.7 * fade * decay(since, 0.9));
    addTo(colour, settings.flash, 0.9 * fade * glitter * decay(since, 2));
    return colour;
  }));
}
