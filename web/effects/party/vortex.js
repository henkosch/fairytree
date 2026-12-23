/* A whirlwind winds itself tighter and faster, is sucked up into the tip, and
 * bursts down over the tree as sparkling dust.
 */
import {
  TAU, ZTOP, addTo, bell, clamp, crests, cycle, decay, distance, glints, mix, onTrunk, ownSeed, paintBy, placesOf,
  rise, settle,
} from '../helpers.js';
import { ribbon } from '../lib/curves.js';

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

const NIGHT = [0, 0, 5];

// ------------------------------------------------------------------------- it winds itself up
const COMES_S = 1.5, DRAINS_S = 1.3;  // at the beginning it fades in, at the end it is sucked up
function whirlwind(age, settings) {
  const wound = age / settings.spin_s;                       // 0 at the beginning, 1 when it bursts
  const comes = rise(age, 0, COMES_S), drained = rise(age, settings.spin_s - DRAINS_S, settings.spin_s);
  return paintBy(settings, (height, angle) => {
    const beside = settings.arms * (angle - armAt(height, age, wound));    // 0 in the middle of an arm
    const colour = [...NIGHT];
    paintArm(colour, beside, comes * notDrained(height, drained), wound, settings);
    addTo(colour, settings.flash, 1.2 * goingUp(height, drained));
    return colour;
  });
}
/** Where the first arm is at a height, as an angle. It turns faster and faster, and is wound tighter. */
function armAt(height, age, wound) {
  const turned = age * (0.12 + 0.24 * wound ** 2);           // turns since the beginning
  const twist = 0.7 + 1.3 * wound ** 2;                      // turns between the foot and the tip
  return TAU * (turned - twist * height);
}
/** An arm changes its colour from one side to the other, and near its middle runs a bright line. The more
 * it is wound, the narrower and brighter it is. */
function paintArm(colour, beside, strength, wound, { arm_1, arm_2, flash }) {
  const armColour = mix(arm_2, arm_1, crests(Math.cos(beside + 0.9), 1));
  addTo(colour, armColour, strength * (0.55 + 0.5 * wound) * ribbon(beside, 2 + 2 * wound));
  addTo(colour, flash, strength * (0.25 + 0.6 * wound) * ribbon(beside - 0.35, 16));
}
const EDGE = 0.15;                    // how soft the lower end is, as a share of the tree
/** It is emptied from below: 0 where nothing is left. */
function notDrained(height, drained) {
  const end = (1 + EDGE) * drained;
  return rise(height, end - EDGE, end);
}
/** All that was sucked up goes as a bright ring towards the tip. */
const goingUp = (height, drained) => drained * bell(height - 1.1 * drained, 0.12 * Math.SQRT1_2);

// ----------------------------------------------------------------------- it bursts into dust
const DUST_PACE = 11;                 // LED spacings a second
const SETTLES_S = 3.4, GONE_S = 5.4;  // from when to when the dust fades
/** A flash runs down from the tip. Behind it dust hangs in the air, glitters and fades. */
function dust(age, time, settings) {
  const left = 1 - rise(age, SETTLES_S, GONE_S);
  return settle(placesOf(settings).map((place, index) => {
    const behind = DUST_PACE * age - distance(place, onTrunk(ZTOP)), since = behind / DUST_PACE;
    const colour = [...NIGHT];
    addTo(colour, settings.flash, 1.3 * bell(behind, 1.5) * decay(age, 3));
    if (behind <= 0) return colour;                          // it is not here yet
    const glitter = glints(time, ownSeed(settings, index), 0.8, 0.6, 0.05, 0.16);
    addTo(colour, mix(settings.arm_1, settings.arm_2, clamp(since / 2, 0, 1)), 0.7 * left * decay(since, 0.9));
    addTo(colour, settings.flash, 0.9 * left * glitter * decay(since, 2));
    return colour;
  }));
}
