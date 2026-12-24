/* Flames lick up through the tree and throw sparks above themselves. */
import {
  REACH, Random, TAU, ZTOP, bell, chanceOf, cycle, decay, distance, fbm3, glow, happenings, noise, onSurface,
  placesOf, ramp, rise, settle, turned,
} from '../helpers.js';

const BLAZE = {
  rise_speed: 1.4,                    // how fast the flames climb
  height: 0.6,                        // how high they reach, as a share of the tree
  swirl: 0.25,                        // how fast they turn round the trunk
  sparks: 6,
  spark: [255, 130, 20],
  seed: 21,
};
const GUSTY = { ...BLAZE, height: 0.3, every_s: 6, speed_leds: 6, gust_seed: 167 };
export default [
  { id: 'blaze', mood: 'calm', defaults: BLAZE, colors: blaze },
  { id: 'blaze_gusty', mood: 'party', defaults: GUSTY, colors: gusty },
];

/** From the dark over red and orange to the pale heart of the fire. */
const FIRE = [
  [0, [0, 0, 0]], [0.22, [80, 0, 0]], [0.42, [255, 15, 0]],
  [0.62, [255, 70, 0]], [0.82, [255, 150, 15]], [1, [255, 220, 120]],
];

/** A calm fire through the whole tree. */
function blaze(time, settings) {
  const reach = settings.height * ZTOP * (0.75 + 0.5 * noise(settings.seed, 0.25 * time));
  const picture = placesOf(settings).map(place => {
    const swirls = turbulence(place, time, settings);
    return ramp(FIRE, heat(place, swirls, reach));
  });
  paintSparks(picture, reach, time, settings);
  return settle(picture);
}

const GUST_LASTS_S = 6;
/** Flames that crouch low and then leap: now and then a gust comes in from a
 * point, and as it passes the fire flares up the tree behind it. */
function gusty(time, settings) {
  const reach = settings.height * ZTOP * (0.85 + 0.3 * noise(settings.seed, 0.25 * time));
  const gusts = happenings(time, { every: settings.every_s, lasts: GUST_LASTS_S, seed: settings.gust_seed });
  const picture = placesOf(settings).map(place => {
    const swirls = turbulence(place, time, settings);
    return ramp(FIRE, heat(place, swirls, reach) + fanned(place, gusts, settings) * (0.6 + 0.8 * swirls));
  });
  paintSparks(picture, reach, time, settings);
  return settle(picture);
}

/** The restless part of a fire, 0 to 1: noise that climbs, and turns round the trunk while it does. */
function turbulence(place, time, { seed, rise_speed, swirl }) {
  const { x, y, z } = turned(place, swirl * time + 0.04 * place.z);
  return fbm3(seed, 0.3 * x, 0.3 * y, 0.16 * z - 0.5 * rise_speed * time);
}
/** Hot below and dark at `reach`, a little hotter inside the tree. */
function heat({ x, y, z }, swirls, reach) {
  const inner = 0.15 * (1 - Math.hypot(x, y) / REACH);
  return (1 - z / reach) * 0.9 + (swirls - 0.5) * 1.3 + inner;
}
/** How much hotter the gusts make the fire at a place: most right behind their front. */
function fanned(place, gusts, { speed_leds: speed }) {
  let hotter = 0;
  for (const { age, point, size } of gusts) {
    const behind = speed * age - distance(place, point);       // below 0: it is not here yet
    const left = 1 - rise(age, GUST_LASTS_S - 2, GUST_LASTS_S);          // or the whole fire would duck at its end
    hotter += size * left * (0.9 * decay(behind, 1.3 * speed) + 0.35 * bell(behind, 1.2));
  }
  return hotter;
}

/** Sparks fly up from the tips of the flames and go out, each in its own rhythm. */
function paintSparks(picture, reach, time, settings) {
  const places = placesOf(settings);
  for (let spark = 0; spark < settings.sparks; spark++) {
    const lasts = 1.4 + 0.3 * spark, { round, share } = cycle(time, lasts, chanceOf(settings.seed * 3 + spark) * lasts);
    const chance = Random(settings.seed * 71 + spark * 1000 + round);
    const z = reach * chance.uniform(0.7, 1) + 9 * share;
    const angle = chance.uniform(0, TAU) + 1.5 * share * chance.uniform(-1, 1);
    glow(picture, places, onSurface(angle, Math.min(z, ZTOP), -0.3), 0.6, settings.spark, 1.3 * (1 - share) ** 1.5);
  }
}
