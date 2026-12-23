/* Mist drifts sideways through a dark fir wood; red berries glow up in it. */
import {
  Random, TAU, addTo, alive, allLeds, bell, bulbId, cycle, distance, fbm3, mix, noise3, placesOf, rise, settle, shade,
  tintTo, turned,
} from '../helpers.js';

export default {
  id: 'pine_mist',
  mood: 'calm',
  defaults: {
    shade: [0, 4, 2],                 // the wood where no mist is
    pine: [0, 150, 40], mist: [0, 130, 165],                 // the mist is now more of the one, now of the other
    drift_s: 15,                      // until it has drifted once round the tree
    berry: [255, 34, 4],
    berries: 30, berry_s: 5,          // how many there are at a time, and how long each glows
    seed: 844,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((place, index) => {
      const colour = [...settings.shade];
      addTo(colour, mistAt(place, time, settings), alive(time, settings, bulbId(settings, index)));
      return colour;
    });
    for (let number = 0; number < settings.berries; number++) paintBerry(picture, places, number, time, settings);
    return settle(picture);
  },
};

/** The light of the mist at a place: thick clouds with dark between them, which also climb a little. */
function mistAt(place, time, { pine, mist, drift_s, seed }) {
  const { x, y, z } = turned(place, -TAU * time / drift_s);
  const thick = rise(fbm3(seed, 0.22 * x, 0.22 * y, 0.2 * z - 0.12 * time), 0.42, 0.62);
  const colour = mix(pine, mist, noise3(seed + 5, 0.15 * x, 0.15 * y, 0.12 * z));
  return shade(colour, thick);
}

const BERRY_SIZE = Math.sqrt(0.6), BERRY_REACH = 3;          // small: one bulb, and a little of its neighbours
/** A berry glows up at one LED and goes out; the next time it hangs somewhere else. */
function paintBerry(picture, places, number, time, { berries, berry_s, berry, seed }) {
  const { round, share } = cycle(time / berry_s + number / berries, 1);          // evenly one after the other
  const chance = Random(seed * 61 + number * 100 + round);
  const point = allLeds[chance.randrange(allLeds.length)], light = Math.sin(Math.PI * share) ** 2;
  places.forEach((place, index) => {
    if (Math.abs(place.z - point.z) > BERRY_REACH) return;
    const strength = light * bell(distance(place, point), BERRY_SIZE);
    if (strength > 0.002) tintTo(picture[index], berry, strength);
  });
}
