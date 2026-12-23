/* A lava lamp: soft blobs of hot wax rise through the tree, cool and sink, and
 * melt into each other where they meet.
 */
import { Random, TAU, ZTOP, addTo, mix, placesOf, pointAt, radiusAt, rise, settle, shade } from '../helpers.js';
import { squareDistance } from '../lib/math.js';

export default {
  id: 'lava',
  mood: 'calm',
  defaults: {
    blobs: 7,
    speed: 0.22,                      // how fast they rise and sink
    size_leds: 2.6,
    wax_1: [255, 45, 0], wax_2: [255, 0, 110],
    core: [255, 190, 40],             // where the wax is hottest
    seed: 9,
  },
  colors(time, settings) {
    const blobs = Array.from({ length: settings.blobs }, (_, number) => blob(number, time, settings));
    return settle(placesOf(settings).map(place => wax(place, blobs, settings)));
  },
};

/** Where a blob is now, its size and its colour. Each goes up and down in its own time and
 * drifts slowly round the trunk, one this way, one that way. High up it is smaller. */
function blob(number, time, settings) {
  const chance = Random(settings.seed * 31 + number);
  const phase = chance.uniform(0, TAU), pace = settings.speed * chance.uniform(0.6, 1.3);
  const height = 0.5 - 0.5 * Math.cos(phase + pace * time), z = ZTOP * (0.04 + 0.86 * height);
  const angle = chance.uniform(0, TAU) + 0.12 * time * (chance.random() < 0.5 ? -1 : 1);
  const point = pointAt(angle, radiusAt(z) * chance.uniform(0.1, 0.6), z);
  const size = settings.size_leds * chance.uniform(0.75, 1.3) * (1 - 0.3 * height);
  return { point, size, colour: number % 2 ? settings.wax_2 : settings.wax_1 };
}

/** What an LED shows of the wax. Every blob warms it, the nearer the more, and where the
 * warmth of all of them together is enough, there is wax: so two that meet become one. */
function wax(place, blobs, settings) {
  const colour = [0, 0, 0];
  let warmth = 0;
  for (const { point, size, colour: own } of blobs) {
    const share = size * size / (squareDistance(place, point) + 0.3);
    warmth += share;
    addTo(colour, own, share);
  }
  const blended = colour.map(part => part / warmth), hot = rise(warmth, 2.5, 5);
  const solid = rise(warmth, 0.8, 1.3), haze = 0.1 * rise(warmth, 0.35, 0.8);
  return shade(mix(blended, settings.core, 0.8 * hot), Math.max(solid, haze));
}
