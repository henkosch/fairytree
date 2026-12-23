/* A magic potion fills the lower half of the tree, glowing in swirling colours,
 * with a glittering vapour above it. Now and then the flask gets a push: the
 * potion sloshes from side to side and splashes drops at the high edge.
 */
import {
  REACH, Random, TAU, ZTOP, addTo, bell, chanceOf, cycle, decay, fbm3, glints, glow, mix, noise, ownSeed, placesOf,
  pointAt, radiusAt, recent, rise, settle, shade,
} from '../helpers.js';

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
    const places = placesOf(settings), push = latestPush(time, settings), surfaceAt = surface(push, time, settings);
    const picture = places.map((place, index) => {
      const own = ownSeed(settings, index), depth = surfaceAt(place) - place.z;
      if (depth < -EDGE_ENDS) return vapour(own, time, settings);
      const colour = depth > 0 ? potion(place, depth, own, time, settings) : [0, 0, 0];
      addTo(colour, settings.surface, bell(depth, EDGE) * (0.7 + 0.3 * noise(own, 2 * time)));
      return colour;
    });
    paintDrops(picture, places, push, surfaceAt, settings);
    paintBubbles(picture, places, time, settings);
    return settle(picture);
  },
};
const EDGE = 0.7, EDGE_ENDS = 1.5;    // the bright edge of the surface: its width, and where the vapour begins

// ------------------------------------------------------------------------------ the sloshing
/** The latest push: how long ago it was, and `toward` which side it went, as an angle. */
function latestPush(time, { push_s, seed }) {
  const { round, age } = cycle(time, push_s);
  return { round, age, toward: Random(seed * 7 + round).uniform(0, TAU) };
}
/** How far the surface still swings to each side after a push, in radians: it calms down. */
const swings = (age, { tilt }) => tilt * decay(age, 4.5);
/** How high the surface is above a point of the floor, as a function of the point: a tilted plane
 * with small ripples, never quite level. */
function surface({ age, toward }, time, settings) {
  const swinging = swings(age, settings) * Math.sin(TAU * age / settings.slosh_s);
  const trembling = 0.06 * Math.sin(TAU * time / (0.7 * settings.slosh_s));
  const slope = 2.2 * Math.tan(swinging + trembling);
  return ({ x, y }) => {
    const aside = x * Math.cos(toward) + y * Math.sin(toward);             // from the trunk to the side of the push
    const ripples = 0.35 * Math.sin(0.8 * x + 3 * time) * Math.sin(0.7 * y - 2.4 * time);
    return settings.level * ZTOP + slope * aside + ripples;
  };
}

// --------------------------------------------------------------------- the vapour and the potion
/** Here and there it glitters. */
const vapour = (own, time, { liquid_1 }) => shade(liquid_1, 0.4 * glints(time, own, 2.5, 0.2, 0.05, 0.3));
/** Dark liquids, and veins of light that rise through them; brightest at the bottom, with white glitter. */
function potion(place, depth, own, time, settings) {
  const deep = 0.6 + 0.4 * (1 - place.z / Math.max(place.z + depth, 1));
  const breath = 0.6 + 0.4 * noise(own + 1, 0.5 * time);
  const light = (0.08 + 0.8 * vein(place, time, settings)) * breath * deep;
  const colour = shade(liquid(place, time, settings), light);
  addTo(colour, [255, 255, 255], 0.8 * glints(time, own + 2, 3, 0.3));
  return colour;
}
/** The three liquids do not mix: each has its clouds, with soft borders. */
function liquid({ x, y, z }, time, { seed, liquid_1, liquid_2, liquid_3 }) {
  const cloud = fbm3(seed, 0.2 * x + 0.3 * Math.sin(0.4 * time), 0.2 * y, 0.2 * z - 0.2 * time);
  return mix(mix(liquid_1, liquid_2, rise(cloud, 0.3, 0.5)), liquid_3, rise(cloud, 0.5, 0.7));
}
/** 1 in a vein of light, 0 between them. */
const vein = ({ x, y, z }, time, { seed }) =>
  rise(fbm3(seed + 9, 0.3 * x, 0.3 * y + 0.2 * time, 0.25 * z - 0.3 * time), 0.5, 0.65);

// ---------------------------------------------------------------------- the drops and bubbles
const DROP_S = 0.9, GRAVITY = 20;     // LED spacings a second, each second
/** The potion is highest at the wall a quarter of a slosh after the push, half a slosh later at the
 * other side, and so on. As long as it swings enough, three drops fly up there and fall back. */
function paintDrops(picture, places, { round, age, toward }, surfaceAt, settings) {
  const half = settings.slosh_s / 2, crests = recent(age - half / 4, { every: half, lasts: DROP_S, late: 0 });
  for (const { number: swing, age: since } of crests) {
    if (swing < 0 || swings(age - since, settings) < 0.2) continue;
    const side = swing % 2 ? -1 : 1;                         // of the direction of the push
    for (let drop = 0; drop < 3; drop++) {
      const chance = Random(settings.seed * 11 + round * 100 + swing * 10 + drop);
      const up = chance.uniform(6, 9), inward = chance.uniform(1, 3), angle = toward + chance.uniform(-0.6, 0.6);
      const point = pointAt(angle, side * (0.7 * REACH - inward * since), 0), from = surfaceAt(point);
      const flown = up * since - GRAVITY / 2 * since ** 2;
      if (flown > -0.5) glow(picture, places, { ...point, z: from + flown }, 0.6, settings.surface, 1.2);
    }
  }
}
/** Five of them climb, each at its own pace and turning a little, and begin anew elsewhere. */
function paintBubbles(picture, places, time, { level, seed }) {
  for (let number = 0; number < 5; number++) {
    const climbs = 2.2 + 0.4 * number, { round, share } = cycle(time, climbs, climbs * chanceOf(seed + number));
    const chance = Random(seed * 13 + number * 1000 + round), z = (level * ZTOP - 1) * share;
    const angle = chance.uniform(0, TAU) + 2 * share, radius = radiusAt(z) * chance.uniform(0.3, 0.9);
    glow(picture, places, pointAt(angle, radius, z), 0.7, [255, 220, 255], 0.9);
  }
}
