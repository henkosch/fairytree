/* The tree fills with water: a foaming surface rises in waves, light ripples
 * under it and bubbles climb. Then it all drains away.
 */
import {
  Random, TAU, ZTOP, addTo, bell, chanceOf, clamp, cycle, fbm3, glow, mix, placesOf, pointAt, radiusAt, rise, settle,
  shade,
} from '../helpers.js';

export default {
  id: 'flood',
  mood: 'calm',
  defaults: {
    cycle_s: 32, fill_s: 10, drain_s: 8,                     // from flood to flood, and how long it comes and goes
    top: 0.85,                                               // how high it rises, as a share of the tree
    waves_leds: 1.2,
    deep: [0, 6, 60], shallow: [0, 110, 255], foam: [170, 235, 255],
    bubbles: 5,
    seed: 12,
  },
  colors(time, settings) {
    const level = waterLevel(time, settings), places = placesOf(settings);
    const picture = places.map(place => water(place, level, time, settings));
    paintBubbles(picture, places, level, time, settings);
    return settle(picture);
  },
};

const DRY_S = 3;                                             // so long the tree is empty between two floods
const EMPTY = -2;                                            // so low that no wave reaches the lowest LED
/** How high the water stands: it rises, stays, and sinks. */
function waterLevel(time, { cycle_s, fill_s, drain_s, top }) {
  const { age } = cycle(time, cycle_s), drains = Math.max(fill_s, cycle_s - drain_s - DRY_S);
  const full = rise(age, 0, fill_s) * (1 - rise(age, drains, drains + drain_s));
  return EMPTY + (ZTOP * top - EMPTY) * full;
}
/** The surface is never flat: three waves cross each other on it. -1.5 to 1.5. */
const waves = ({ x, y }, time) =>
  (Math.sin(0.55 * x + 1.4 * time) + Math.sin(0.5 * y - 1.1 * time) + Math.sin(0.35 * (x - y) + 0.8 * time)) / 2;

const FOAM_LEDS = 0.6, DEEP_LEDS = 10;                       // how thick the foam is, and where the water is darkest
/** What an LED shows: nothing above the water, foam at its surface, and below it ripples of light. */
function water(place, level, time, settings) {
  const depth = level + settings.waves_leds * waves(place, time) - place.z;
  if (depth < -3 * FOAM_LEDS) return [0, 0, 0];
  const foam = shade(settings.foam, bell(depth, FOAM_LEDS));
  if (depth <= 0) return foam;
  const blue = mix(settings.shallow, settings.deep, clamp(depth / DEEP_LEDS, 0, 1));
  // Out of the foam: at once it would be a jump, and in the waves the surface goes up and down.
  const colour = shade(blue, ripples(place, time, settings) * rise(depth, 0, 2 * FOAM_LEDS));
  addTo(colour, foam, 1);
  return colour;
}
function ripples({ x, y, z }, time, { seed }) {
  const ripple = fbm3(seed, 0.35 * x + 0.3 * time, 0.35 * y - 0.25 * time, 0.2 * z + 0.15 * time);
  return 0.4 + 0.9 * rise(ripple, 0.45, 0.65);
}

/** Each climbs at its own pace, turning a little round the trunk, bursts at the surface and begins anew elsewhere. */
function paintBubbles(picture, places, level, time, { bubbles, foam, seed }) {
  if (level <= 2) return;                                    // too shallow for them
  for (let number = 0; number < bubbles; number++) {
    const climbs = 2 + 0.37 * number, { round, share } = cycle(time, climbs, climbs * chanceOf(seed + number));
    const chance = Random(seed * 53 + number * 1000 + round), z = (level - 1) * share;
    const angle = chance.uniform(0, TAU) + 2 * share, radius = radiusAt(z) * chance.uniform(0.3, 0.9);
    glow(picture, places, pointAt(angle, radius, z), 0.8, foam);
  }
}
