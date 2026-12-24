/* Every beat throws a stone into the tree. It splashes where it falls, and a shell of light
 * opens there, slows down and fades, while the water behind it glimmers. Deep drums throw
 * warm ones that fall low, bells and rattles cool ones that fall high.
 */
import {
  Random, addTo, bell, blank, decay, distance, glow, lighter, noise, pick, placesOf, rise, settle, somewhere, ownSeed,
} from '../helpers.js';

export default {
  id: 'ripples', mood: 'party', sound: true, flashes: true,
  defaults: { water: [0, 2, 16], ring_1: [0, 190, 255], ring_2: [120, 20, 255], ring_3: [255, 95, 10], seed: 51 },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.water.map(value => value * rise(sound.swell, 0, 0.25)));
    for (const beat of sound.beats) if (beat.age < LASTS_S) paintRing(picture, places, beat, time, settings);
    return settle(picture);
  },
};

const LASTS_S = 2;
const DEEP = 0.4; // below that a beat is a drum or a bass
const FARTHEST = 7; // LED spacings, for the strongest beat
function paintRing(picture, places, { number, age, strength, high }, time, settings) {
  const chance = Random(settings.seed * 100 + number);
  const { point } = somewhere(chance, 2 + 8 * high, 13 + 10 * high);
  const colour = pick(high < DEEP ? [settings.ring_3, settings.ring_2] : [settings.ring_1, settings.ring_1, settings.ring_2], number);
  const reach = FARTHEST * (0.5 + 0.5 * strength);
  const front = reach * (1 - decay(age, 0.55));
  const speed = (reach / 0.55) * decay(age, 0.55);
  const light = strength * (0.2 + 1.2 * decay(age, 0.42)) * (1 - rise(age, 0.6, LASTS_S));
  glow(picture, places, point, 2, lighter(colour, 0.25), 1.8 * strength * decay(age, 0.3));
  places.forEach((place, index) => {
    const behind = front - distance(place, point); // below 0: it has not come so far
    if (behind < -4) return;
    const edge = bell(behind, 0.75 + 0.05 * speed);
    const glimmer = noise(ownSeed(settings, index), 3 * time) * 0.35 * decay(behind, 1.6) * rise(age, 0.1, 0.5);
    addTo(picture[index], colour, light * (edge + glimmer));
  });
}
