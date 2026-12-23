/* Mother-of-pearl: soft colours slide into each other as if the light fell on
 * a shell from ever new directions, with slow glimmers on top.
 */
import {
  addTo, bulbId, chanceOf, fbm3, glints, mix, mod, noise, placesOf, rise, settle, shade, smooth,
} from '../helpers.js';
import { pick } from '../lib/colour.js';

export default {
  id: 'pearl',
  mood: 'calm',
  defaults: {
    flow: 0.16,                       // how fast the colours and the light move over the shell
    seed: 1055,
  },
  colors(time, settings) {
    const { flow, seed } = settings, drift = flow * time;
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index), shine = shineAt(place, drift, seed);
      const breath = 1 - 0.35 * noise(seed + number, 1.2 * time);
      const colour = shade(nacre(place, number, drift, seed), breath * (0.06 + 0.8 * shine));
      const glimmer = glints(time, seed * 100 + number * 5, 3.2, 0.3, 0.22, 0.45);
      addTo(colour, GLIMMER, 0.8 * glimmer * (0.25 + 0.75 * shine));
      return colour;
    }));
  },
};

const GLIMMER = [255, 225, 205];
const COLOURS = [[255, 60, 85], [255, 135, 50], [255, 195, 120], [60, 205, 150], [70, 120, 255], [185, 70, 255]];
/** The colour of the shell at a place. The thickness of its thin layers decides it:
 * they are bent like clouds, and the colours come again and again as they grow thicker. */
function nacre({ x, y, z }, number, drift, seed) {
  const bend = fbm3(seed, 0.16 * x + 0.5 * drift, 0.16 * y, 0.11 * z - 0.4 * drift);
  const thickness = 1.9 * bend + 0.03 * z + 0.35 * drift + 0.12 * chanceOf(number * 3);
  const step = COLOURS.length * mod(thickness, 1), before = Math.floor(step);
  return mix(pick(COLOURS, before), pick(COLOURS, before + 1), smooth(step - before));
}
/** Where the light falls just now, 0 to 1: patches that drift another way than the colours. */
function shineAt({ x, y, z }, drift, seed) {
  const patches = fbm3(seed + 9, 0.24 * x - 1.6 * drift, 0.24 * y + 1.1 * drift, 0.17 * z + 1.3 * drift);
  return rise(patches, 0.36, 0.62);
}
