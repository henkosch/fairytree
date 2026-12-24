/* Bands of light with wavy edges, unequal and each with a life of its own.
 * Swaying, they roll up a while and then back, or swinging, round the tree and
 * back: one way for ever gets boring.
 */
import { TAU, ZTOP, bell, chanceOf, clamp, mod, noise, noise3, soft, uneven } from '../../helpers.js';
import { colors, direction, number, speed, turnOf } from './settings.js';

export default {
  id: 'bands', blend: 'add', strength: 0.9,
  settings: [
    colors('#b4000f', '#ff8c14'),
    speed(),
    number('count', 1, 8, 1, 3),
    number('width', 0.15, 0.8, 0.05, 0.4),                   // as a share of the way from one band to the next
    number('waviness', 0, 1, 0.05, 0.5),
    direction('sway', 'up', 'down', 'swing', 'clockwise', 'anticlockwise'),
  ],
  paint(time, settings, canvas) {
    const { count, seed } = settings, layerTime = time * settings.speed, own = uneven(layerTime, seed);
    const isRound = settings.direction === 'swing' || settings.direction.endsWith('clockwise');
    const moved = way(own, settings), width = soft(0.42 * settings.width, 0.25 * calm(count) * settings.speed);
    canvas.places.forEach((place, index) => {
      const across = isRound ? place.angle / TAU : place.z / ZTOP;
      const at = across * count - moved + bend(place, own, settings), nearest = Math.round(at);
      for (let k = nearest - 1; k <= nearest + 1; k++) {
        const band = isRound ? mod(k, count) : k;            // round the tree the first is the last one's neighbour
        const light = bandLight(at - k, band, width, own, seed);
        if (light <= 0) continue;
        const breath = canvas.breath(index, layerTime, seed, 0.35);
        canvas.add(index, turnOf(settings.colors, band, count, own), light * breath);
      }
    });
  },
};

// Here the unit is a band: `at` is 0 in the middle of the first one, 1 in that of the second.
/** Many bands go slower, or they would flicker by: at most about a quarter of this passes in a second. */
const calm = count => Math.min(count, 4);
/** How many bands have passed. */
function way(own, { count, direction: where, seed }) {
  switch (where) {
    case 'up': return 0.11 * calm(count) * own;
    case 'down': return -0.11 * calm(count) * own;
    case 'clockwise': return -0.08 * calm(count) * own;
    case 'anticlockwise': return 0.08 * calm(count) * own;
    case 'swing': return calm(count) * (0.9 * noise(seed + 1, 0.12 * own) + 0.06 * Math.sin(0.6 * own));
    default: return 1.1 * calm(count) * noise(seed + 1, 0.16 * own) + 0.3 * Math.sin(0.5 * own);
  }
}
/** What makes the edges wavy. */
const bend = ({ x, y, z }, own, { waviness, seed }) =>
  waviness * (1.6 * noise3(seed + 2, 0.17 * x, 0.17 * y, 0.17 * z + 0.12 * own) - 0.8);
/** How bright a band is so far from its middle. The bands do not lie quite evenly, and each swells and fades. */
function bandLight(away, band, width, own, seed) {
  const shifted = away - 0.3 * (chanceOf(seed * 31 + band) - 0.5);
  const swell = 0.45 + 0.55 * noise(seed * 47 + band, 0.5 * own);
  // What it still has at 1.3 is taken off, so a band is gone where the next one takes its place.
  return clamp((bell(shifted, width) - bell(1.3, width)) * swell, 0, 1);
}
