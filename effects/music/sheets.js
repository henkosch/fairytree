/* A beat cuts through the tree: a level of light, thin as a sheet and never tilted twice the
 * same way, leaps in from one side and sweeps to the other. Deep ones come from below, high ones
 * from above.
 */
import {
  Random, TAU, addTo, bell, blank, decay, fromMiddle, pick, placesOf, rise, settle, tilted,
} from '../helpers.js';

export default {
  id: 'sheets', mood: 'party', sound: true,
  defaults: { night: [0, 2, 10], sheet_1: [255, 0, 95], sheet_2: [0, 180, 255], sheet_3: [255, 120, 8], seed: 15 },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    for (const beat of sound.beats) {
      if (beat.strength > STRONG && beat.age < LASTS_S) paintCut(picture, places, beat, settings);
    }
    return settle(picture);
  },
};

const STRONG = 0.4;
const LASTS_S = 1.6;
const BEGINS = 5; // LED spacings from the middle of the tree
const LEAP = 3; // LED spacings, in the first moments
const PACE = 8.5; // LED spacings a second, afterwards
function paintCut(picture, places, { number, age, strength, high }, settings) {
  const chance = Random(settings.seed * 100 + number);
  const { axis, level } = tilted(chance.uniform(0.25, 1.3), chance.uniform(0, TAU));
  const way = high < 0.5 ? 1 : -1; // up or down
  const colour = pick([settings.sheet_1, settings.sheet_2, settings.sheet_3], number);
  const front = PACE * age + LEAP * (1 - decay(age, 0.2)) - BEGINS;
  const light = strength * rise(age, -0.03, 0.03) * (0.45 + 0.2 * decay(age, 0.3)) * (1 - rise(age, 0.6, LASTS_S));
  places.forEach((place, index) => {
    const behind = front - way * fromMiddle(place, axis);
    if (behind < -4) return;
    // Longer on one side of the trunk than on the other.
    const side = 0.12 + 0.88 * rise(place.x * level.x + place.y * level.y, -3, 3);
    const softer = 1 - 0.55 * rise(place.height, 0.5, 1); // the tip has so few lights that it would flash
    addTo(picture[index], colour, light * softer * side * (bell(behind, 1) + 0.14 * decay(behind, 2.5) * rise(behind, 0, 1)));
  });
}
