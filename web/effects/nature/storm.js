/* A thunderstorm: dark clouds drift over the tree. Again and again a jagged bolt
 * with branches strikes down it, flickers, lights up the whole sky and leaves a
 * violet glow.
 */
import {
  Random, TAU, ZTOP, addTo, clamp, decay, glow, noise3, onSurface, placesOf, recent, settle, shade,
} from '../helpers.js';

export default {
  id: 'storm',
  mood: 'party',
  flashes: true,
  defaults: {
    every_s: 2.4,                     // from one bolt to the next
    bolt: [210, 215, 255],
    after: [110, 40, 255],            // what glows on where it struck
    clouds: [0, 0, 45],
    seed: 44,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = places.map(place => cloud(place, time, settings));
    for (const number of recent(time, settings.every_s, BOLT_S)) {
      const chance = Random(settings.seed * 37 + number);
      const age = time - (number * settings.every_s + chance.uniform(0, 0.6 * settings.every_s));
      if (age >= 0 && age <= BOLT_S) paintBolt(picture, places, bolt(chance), age, settings);
    }
    return settle(picture);
  },
};

function cloud({ x, y, z }, time, { seed, clouds }) {
  const thick = noise3(seed, 0.22 * x + 0.15 * time, 0.22 * y, 0.15 * z - 0.05 * time);
  return shade(clouds, clamp((thick - 0.3) / 0.5, 0, 1));
}

// ------------------------------------------------------------------------------ the bolt
const BOLT_S = 1.8;
/** The points of a bolt, from the top down: { angle, z, isMain }. It zigzags, and now and then a short
 * branch leaves it on a slant. */
function bolt(chance) {
  const points = [];
  function strike(angle, z, steps, slant, isMain) {
    for (let step = 0; step < steps && z > 0; step++) {
      points.push({ angle, z, isMain });
      angle += slant + chance.uniform(-0.22, 0.22);
      z -= 0.9;
      const hasBranch = isMain && chance.random() < 0.12;
      if (hasBranch) strike(angle, z, chance.randrange(5) + 4, chance.uniform(-0.35, 0.35), false);
    }
  }
  const angle = chance.uniform(0, TAU), top = ZTOP * chance.uniform(0.85, 1);
  strike(angle, top, Math.round(ZTOP * chance.uniform(0.6, 1.05)), chance.uniform(-0.05, 0.05), true);
  return points;
}
function paintBolt(picture, places, points, age, settings) {
  const light = flicker(age), after = 0.45 * decay(age, 0.6);
  for (const { angle, z, isMain } of points) {
    const point = onSurface(angle, z, 0.2);
    glow(picture, places, point, isMain ? 0.75 : 0.55, settings.bolt, light * (isMain ? 1.4 : 0.9));
    glow(picture, places, point, isMain ? 1.1 : 0.8, settings.after, after);
  }
  for (const colour of picture) addTo(colour, settings.bolt, 0.12 * light);         // the whole sky lights up
}
/** Three strokes run down the same way, each weaker than the one before: { at, strength }. */
const STROKES = [{ at: 0, strength: 1 }, { at: 0.09, strength: 0.75 }, { at: 0.22, strength: 0.5 }];
const flicker = age => Math.max(...STROKES.map(({ at, strength }) => strength * decay(age - at, 0.05)));
