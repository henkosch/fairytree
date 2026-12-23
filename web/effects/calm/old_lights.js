/* Grandmother's fairy lights: warm bulbs, each its own shade, swell and fade
 * each at its own pace, while four coloured lights wander about inside the tree.
 */
import {
  ZTOP, bell, bulbId, chanceOf, distance, mix, noise, placesOf, pointAt, radiusAt, rise, settle, shade, tintTo, wide,
} from '../helpers.js';

export default {
  id: 'old_lights',
  mood: 'calm',
  defaults: {
    pulse_s: 1.35,                    // about so long a bulb takes to swell or to fade
    bulb_1: [255, 92, 10], bulb_2: [255, 165, 72],           // each bulb is somewhere between them
    seed: 1011,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((_, index) => bulb(bulbId(settings, index), time, settings));
    WISPS.forEach((colour, number) => paintWisp(picture, places, colour, number, time));
    return settle(picture);
  },
};

/** A warm bulb, never quite dark. */
function bulb(number, time, { pulse_s, bulb_1, bulb_2, seed }) {
  const pace = pulse_s * (0.7 + 0.9 * chanceOf(number * 3 + seed));
  const swell = rise(noise(seed * 50 + number, time / pace + 50 * chanceOf(number * 11)), 0.15, 0.9);
  return shade(mix(bulb_1, bulb_2, chanceOf(number * 7 + seed)), 0.06 + 0.86 * swell);
}

const WISPS = [[255, 0, 45], [0, 225, 75], [25, 75, 255], [190, 20, 255]];
const WISP_SIZE = Math.sqrt(3.2);      // 1.8 LED spacings
/** The bulbs around a wandering light take on its colour. */
function paintWisp(picture, places, colour, number, time) {
  const strength = rise(1.3 * Math.sin(0.19 * time + 1.57 * number), -0.5, 0.5);         // it comes and goes
  const point = wandering(number, time), size = wide(WISP_SIZE);
  places.forEach((place, index) => {
    tintTo(picture[index], colour, strength * bell(distance(place, point), size));
  });
}
/** Where such a light is: up and down, in and out, and round the trunk, every other one the other way. */
function wandering(number, time) {
  const way = number % 2 ? -1 : 1;
  const angle = way * 0.42 * time + 1.6 * number + 0.9 * Math.sin(0.37 * time + 2 * number);
  const height = 0.42 + 0.34 * Math.sin(0.23 * time + 1.9 * number) + 0.08 * Math.sin(0.61 * time + number);
  const fromTrunk = 0.62 + 0.3 * Math.sin(0.5 * time + 2.4 * number);      // 1 would be the surface
  return pointAt(angle, fromTrunk * radiusAt(ZTOP * height), ZTOP * height);
}
