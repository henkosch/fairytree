/* Magic smoke with faint sparkles caught inside. In the first version slow wisps
 * curl up and round the tree, violet, teal and rose. In the second a puff bursts
 * out now and then from a point of the dark tree, billows, climbs and thins out.
 */
import {
  addTo, bell, blank, chanceOf, comeAndGo, decay, distance, fbm3, glints, happenings, mix, mod, noise, noise3,
  placesOf, rise, settle, shade, turned,
} from '../helpers.js';
import { ownNumber } from '../lib/tree.js';

const SMOKE = {
  rise: 0.5,                          // how fast it climbs
  curl: 0.15,                         // how much it winds round the trunk
  colour_1: [120, 0, 255], colour_2: [0, 170, 200], colour_3: [255, 0, 120],
  seed: 103,
};
const PUFFS = { ...SMOKE, every_s: 3, grow_leds: 8, life_s: 5, puff_seed: 181 };
export default [
  { id: 'smoke', mood: 'calm', defaults: SMOKE, colors: wisps },
  { id: 'smoke_puff', mood: 'calm', defaults: PUFFS, colors: puffs },
];

// ------------------------------------------------------------------------------ slow wisps
function wisps(time, settings) {
  return settle(placesOf(settings).map((place, index) => {
    const own = ownNumber(settings, index), thick = wisp(place, time, settings);
    const breath = 0.6 + 0.4 * noise(own, 0.6 * time);
    const colour = shade(tint(place, time, settings), thick ** 2 * breath);
    addTo(colour, [200, 200, 200], thick * glints(time, own, 2.2, 0.3, 0.03, 0.2));
    return colour;
  }));
}
/** How thick the smoke is at a place, 0 to 1. It climbs and winds itself round the trunk. */
function wisp(place, time, settings) {
  const { x, y, z } = turned(place, settings.curl * place.z + 0.2 * time);
  return rise(fbm3(settings.seed, 0.22 * x, 0.22 * y, 0.14 * z - 0.3 * settings.rise * time), 0.5, 0.62);
}
/** Each colour has large clouds of its own, which climb slowly; their borders are soft. */
function tint({ x, y, z }, time, { seed, colour_1, colour_2, colour_3 }) {
  const cloud = noise3(seed + 5, 0.08 * x, 0.08 * y, 0.06 * z - 0.05 * time);
  return mix(mix(colour_1, colour_2, rise(cloud, 0.3, 0.5)), colour_3, rise(cloud, 0.5, 0.7));
}

// ----------------------------------------------------------------------------------- puffs
const PUFF_COLOURS = [[120, 0, 255], [0, 170, 200], [255, 0, 120], [60, 0, 255], [0, 200, 140]];
function puffs(time, settings) {
  const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
  for (const puff of happenings(time, settings.every_s, settings.puff_seed, settings.life_s)) {
    paintPuff(picture, places, puffNow(puff, time, settings), time, settings);
  }
  return settle(picture);
}
/** A puff bursts out quickly, grows slower and slower, climbs, and thins out. How bright its `smoke` is now, and the
 * `rim` around it, which shines only at the beginning. */
function puffNow({ at, point, size }, time, { grow_leds, life_s }) {
  const age = time - at, seen = comeAndGo(age, life_s, 0.3, 0.4 * life_s);
  return {
    number: Math.round(100 * at), age,
    middle: { ...point, z: point.z + 1.2 * age }, radius: grow_leds * size * (1 - decay(age, 1.1)),
    smoke: seen * decay(age, 0.45 * life_s), rim: 0.6 * seen * decay(age, 1.2),
  };
}
function paintPuff(picture, places, { number, age, middle, radius, smoke, rim }, time, settings) {
  const colour = PUFF_COLOURS[Math.floor(chanceOf(number) * PUFF_COLOURS.length)];
  const billows = ({ x, y, z }) =>
    rise(fbm3(settings.seed + mod(number, 97), 0.3 * x, 0.3 * y, 0.25 * z - 0.4 * age), 0.35, 0.55);
  places.forEach((place, index) => {
    const away = distance(place, middle);
    if (away > radius + 2.5) return;
    const thick = smoke * (1 - rise(away, 0, Math.max(radius, 0.5)) ** 2);
    addTo(picture[index], colour, 2.4 * thick * billows(place) + rim * bell(away - radius, 0.9));
    const glitter = glints(time, ownNumber(settings, index) + number, 1.2, 0.35, 0.03, 0.15);
    addTo(picture[index], [230, 230, 230], 0.6 * thick * glitter);
  });
}
