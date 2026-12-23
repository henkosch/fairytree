/* Northern lights: curtains fold round the tree, and their rays hang straight
 * down in them.
 */
import {
  TAU, addTo, bell, crests, decay, happenings, noise, placesOf, rgb, settle, shade, turnBy,
} from '../helpers.js';
import { wire } from '../lib/wire.js';

export const AURORA = {
  sky: [3, 3, 32],
  low: [0, 136, 74],                  // the curtain that burns low
  high: [94, 0, 100],                 // the one high up
  rays: [65, 84, 62],
  // Until each has swayed to and fro: about 10, 8, 7, 9 and 4 seconds, so they never meet in the same way again.
  bend_s: TAU / 0.63, fold_s: TAU / 0.8, low_s: TAU / 0.93, high_s: TAU / 0.68, rays_s: TAU / 1.6,
};
const SURGING = {
  ...AURORA,
  rest: 0.25,                         // how bright they are between two surges
  surge_s: 5, speed_leds: 6, seed: 131,
};
export default [
  { id: 'aurora', mood: 'calm', defaults: AURORA, colors: alongTheWire },
  { id: 'aurora_3d', mood: 'calm', defaults: AURORA, colors: roundTheTree },
  { id: 'aurora_surging', mood: 'calm', defaults: SURGING, colors: surging },
];

/** Real curtains: they hang round the tree, one low, one high up. */
export function roundTheTree(time, settings) {
  const moved = movement(time, settings);
  return placesOf(settings).map(place => coloured(settings, hung(place, moved)));
}
/** The first version: the same folds along the wire. */
export function alongTheWire(time, settings) {
  const moved = movement(time, settings), { step } = wire(settings);
  return placesOf(settings).map((_, index) => coloured(settings, folds(TAU * (index * step) / 200, 0, moved)));
}
function coloured({ sky, low, high, rays }, light) {
  const colour = [...sky];
  addTo(colour, high, light.high);
  addTo(colour, low, light.low);
  addTo(colour, rays, light.rays * light.low);
  return rgb(...colour);
}

// --------------------------------------------------------------------------- the curtains
/** How far each movement of the curtains has come, as angles. */
function movement(time, settings) {
  const angle = lasts => TAU * time / lasts;
  return {
    bend: angle(settings.bend_s), fold: angle(settings.fold_s),
    low: angle(settings.low_s), high: angle(settings.high_s), rays: angle(settings.rays_s),
  };
}
/** How bright each curtain is in a direction, 0 to 1. `shiver` moves the rays to and fro. */
function folds(angle, height, moved, shiver = 0) {
  const bend = 0.8 * Math.sin(3 * angle + moved.bend + 1.5 * height) + 0.42 * Math.cos(7 * angle - moved.fold - height);
  return {
    low: crests(Math.cos(4 * angle - moved.low + bend), 3),
    high: crests(Math.sin(5 * angle + moved.high - 0.7 * bend), 4),
    rays: crests(Math.cos(13 * angle + moved.rays + 2 * bend + shiver), 6),
  };
}
const LOW_WIDTH = 0.3 * Math.SQRT1_2;                        // a fifth of the tree
/** The folds at an LED, each curtain at its height. */
function hung({ angle, height }, moved, shiver) {
  const { low, high, rays } = folds(angle, height, moved, shiver);
  return { low: low * (0.35 + 0.65 * bell(height - 0.4, LOW_WIDTH)), high: high * (0.3 + 0.7 * height), rays };
}

// ------------------------------------------------------------------------ the surging ones
const SURGE_LASTS_S = 7;
const EDGE = [140, 255, 200];
/** The curtains burn low. Now and then a surge runs sideways round the tree: they
 * blaze up behind its bright edge, the rays shiver, and it all sinks back. */
function surging(time, settings) {
  const surges = happenings(time, { every: settings.surge_s, lasts: SURGE_LASTS_S, seed: settings.seed });
  const moved = movement(time, settings);
  return settle(placesOf(settings).map((place, index) => {
    const { edge, lift, shiver } = surgeAt(place, surges, settings);
    const light = hung(place, moved, 3 * shiver * Math.sin(9 * time));
    const trembling = 0.6 + 0.8 * noise(settings.seed * 1000 + index, 6 * time) * Math.min(1, shiver);
    const colour = shade(settings.sky, Math.min(1, 0.35 + 0.4 * lift));
    addTo(colour, settings.high, light.high * lift);
    addTo(colour, settings.low, light.low * lift);
    addTo(colour, settings.rays, light.rays * light.low * (1 + 2 * shiver) * trembling * lift);
    addTo(colour, EDGE, edge * (0.4 + 0.6 * light.low));
    return colour;
  }));
}
/** What the surges do to an LED: the bright `edge` of one that passes, how far they
 * `lift` the curtains behind it, and how much the rays `shiver`. */
function surgeAt(place, surges, { rest, speed_leds: speed }) {
  const fromTrunk = Math.max(Math.hypot(place.x, place.y), 2);
  let edge = 0, lift = rest, shiver = 0;
  for (const surge of surges) {
    const { age } = surge, strength = decay(age, 3.5) * surge.size;
    const away = Math.abs(turnBy(place.angle, surge.angle)) * fromTrunk + 0.4 * Math.abs(place.z - surge.point.z);
    const behind = speed * age - away;                    // below 0: it is not here yet
    edge += strength * bell(behind, 1.1);
    lift += 1.8 * strength * decay(behind, 3 * speed);
    shiver += strength * decay(behind, 2 * speed);
  }
  return { edge, lift, shiver };
}
