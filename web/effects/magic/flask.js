/* A magic potion fills the lower half of the tree, glowing in swirling colours,
 * with a glittering vapour above it. Now and then the flask gets a push: the
 * potion sloshes from side to side and splashes drops at the high edge.
 */
import {
  REACH, Random, TAU, ZTOP, addTo, bell, chanceOf, cycle, decay, fbm3, glints, glow, mix, noise, placesOf, pointAt,
  radiusAt, rise, settle, shade,
} from '../helpers.js';
import { ownNumber } from '../lib/tree.js';

export default {
  id: 'flask',
  mood: 'party',
  defaults: {
    level: 0.45,                      // how full it is, as a share of the tree
    slosh_s: 2.6,                     // to one side and back
    tilt: 0.55,                       // how much a push tilts the surface, in radians
    push_s: 11,
    liquid_1: [150, 0, 255], liquid_2: [255, 0, 140], liquid_3: [0, 150, 255],
    surface: [255, 170, 255],
    seed: 91,
  },
  colors(time, settings) {
    const places = placesOf(settings), push = latestPush(time, settings);
    const surfaceAt = surface(push, time, settings);
    const picture = places.map((place, index) =>
      potion(place, surfaceAt(place), ownNumber(settings, index), time, settings));
    paintDrops(picture, places, push, surfaceAt, settings);
    paintBubbles(picture, places, time, settings);
    return settle(picture);
  },
};

// ------------------------------------------------------------------------------ the sloshing
function latestPush(time, settings) {
  const { round, age } = cycle(time, settings.push_s), chance = Random(settings.seed * 7 + round);
  return { round, age, toward: chance.uniform(0, TAU) };
}
/** How far the surface still swings to each side after a push: it calms down. */
const swings = (age, { tilt }) => tilt * decay(age, 4.5);
/** How high the surface is above a point of the floor: a tilted plane with small ripples. It is never quite level. */
function surface({ age, toward }, time, settings) {
  const swinging = swings(age, settings) * Math.sin(TAU * age / settings.slosh_s);
  const trembling = 0.06 * Math.sin(TAU * time / (0.7 * settings.slosh_s));
  const slope = 2.2 * Math.tan(swinging + trembling);
  const slopeX = slope * Math.cos(toward), slopeY = slope * Math.sin(toward);
  return ({ x, y }) => {
    const ripples = 0.35 * Math.sin(0.8 * x + 3 * time) * Math.sin(0.7 * y - 2.4 * time);
    return settings.level * ZTOP + slopeX * x + slopeY * y + ripples;
  };
}

// -------------------------------------------------------------------------------- the potion
/** What an LED shows: vapour far above the surface, its bright edge, and the liquid below it. */
function potion(place, surfaceZ, own, time, settings) {
  const depth = surfaceZ - place.z;
  if (depth < -1.5) return shade(settings.liquid_1, 0.4 * glints(time, own, 2.5, 0.2, 0.05, 0.3));
  const edge = shade(settings.surface, bell(depth, 0.7) * (0.7 + 0.3 * noise(own, 2 * time)));
  if (depth <= 0) return edge;
  const deeper = 0.6 + 0.4 * (1 - place.z / Math.max(surfaceZ, 1));                    // brightest at the bottom
  const breath = 0.6 + 0.4 * noise(own + 1, 0.5 * time);
  const colour = shade(swirl(place, time, settings), (0.08 + 0.8 * vein(place, time, settings)) * breath * deeper);
  addTo(colour, edge, 1);
  addTo(colour, [255, 255, 255], 0.8 * glints(time, own + 2, 3, 0.3));
  return colour;
}
/** The three liquids do not mix: each has its clouds, with soft borders. */
function swirl({ x, y, z }, time, { seed, liquid_1, liquid_2, liquid_3 }) {
  const cloud = fbm3(seed, 0.2 * x + 0.3 * Math.sin(0.4 * time), 0.2 * y, 0.2 * z - 0.2 * time);
  return mix(mix(liquid_1, liquid_2, rise(cloud, 0.3, 0.5)), liquid_3, rise(cloud, 0.5, 0.7));
}
/** Veins of light rise through it, 0 to 1; between them it is dark. */
const vein = ({ x, y, z }, time, { seed }) =>
  rise(fbm3(seed + 9, 0.3 * x, 0.3 * y + 0.2 * time, 0.25 * z - 0.3 * time), 0.5, 0.65);

// ---------------------------------------------------------------------- the drops and bubbles
const DROP_S = 0.9;
/** Three drops fly up wherever the potion is highest at the wall, as long as it swings enough. */
function paintDrops(picture, places, { round, age, toward }, surfaceAt, settings) {
  for (let swing = 0; swing < 8; swing++) {
    const highest = (swing + 0.25) * settings.slosh_s / 2, since = age - highest;
    if (since < 0 || since > DROP_S || swings(highest, settings) < 0.2) continue;
    const side = swing % 2 ? -1 : 1;                         // of the direction of the push
    for (let drop = 0; drop < 3; drop++) {
      const chance = Random(settings.seed * 11 + round * 100 + swing * 10 + drop);
      const up = chance.uniform(6, 9), inward = chance.uniform(1, 3), angle = toward + chance.uniform(-0.6, 0.6);
      const point = pointAt(angle, side * (0.7 * REACH - inward * since), 0), from = surfaceAt(point);
      point.z = from + up * since - 10 * since ** 2;
      if (point.z > from - 0.5) glow(picture, places, point, 0.6, settings.surface, 1.2);
    }
  }
}
/** Each bubble climbs from the bottom to the surface, on another way every time. */
function paintBubbles(picture, places, time, settings) {
  for (let bubble = 0; bubble < 5; bubble++) {
    const lasts = 2.2 + 0.4 * bubble;
    const { round, share } = cycle(time, lasts, lasts * chanceOf(settings.seed + bubble));
    const chance = Random(settings.seed * 13 + bubble * 1000 + round), z = (settings.level * ZTOP - 1) * share;
    const angle = chance.uniform(0, TAU) + 2 * share, radius = radiusAt(z) * chance.uniform(0.3, 0.9);
    glow(picture, places, pointAt(angle, radius, z), 0.7, [255, 220, 255], 0.9);
  }
}
