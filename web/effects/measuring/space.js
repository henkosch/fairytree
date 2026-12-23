/* Shows how true the map is: thin surfaces of light pass through the tree one
 * after another. With a good map each is a clean ring or band.
 */
import {
  REACH, TAU, ZTOP, bell, cycle, distance, mod, onTrunk, placesOf, rise, settle, shade, wide,
} from '../helpers.js';

export default {
  id: 'space',
  measuring: true,
  defaults: {
    width_leds: 1,
    step_s: 5,                        // so long each surface takes through the tree
    level: [0, 200, 255],             // rises from the foot to the tip
    cross_1: [255, 0, 170],           // upright, from one side to the other
    cross_2: [255, 170, 0],           // the same, at right angles to it
    beam: [40, 255, 60],              // turns round the trunk like that of a lighthouse
    ball: [255, 235, 210],            // grows from the middle
  },
  colors(time, settings) {
    const { round, share } = cycle(time, settings.step_s), width = wide(settings.width_leds);
    const [name, awayFrom] = SURFACES[mod(round, SURFACES.length)];
    return settle(placesOf(settings).map(place => shade(settings[name], bell(awayFrom(place, share), width))));
  },
};

/** One after the other: the setting with its colour, and how far a place is from it
 * when a `share` of its time is over, 0 to 1. */
const SURFACES = [
  ['level', ({ z }, share) => z - between(-2, ZTOP + 2, share)],
  ['cross_1', ({ x }, share) => x - between(-REACH - 1, REACH + 1, share)],
  ['cross_2', ({ y }, share) => y - between(-REACH - 1, REACH + 1, share)],
  ['beam', fromBeam],
  ['ball', (place, share) => distance(place, onTrunk(ZTOP / 2)) - between(0, ZTOP / 2 + 2, share)],
];
/** Gently from one place to another. */
const between = (from, to, share) => from + (to - from) * rise(share, 0, 1);
/** Half a plane, from the trunk outwards. It turns evenly. */
function fromBeam({ x, y }, share) {
  const turn = TAU * share, isOnItsSide = x * Math.cos(turn) + y * Math.sin(turn) > 0;
  return isOnItsSide ? y * Math.cos(turn) - x * Math.sin(turn) : Infinity;
}
