/* Somebody pokes the fire at every beat: sparks fly from one place, white gold at
 * first, and each cools in its own time, through orange to a deep red. A deep one stirs it
 * at the foot, a high one near the tip.
 */
import {
  Random, addTo, chanceOf, decay, distance, paintBy, ramp, rise, shade, somewhere,
} from '../helpers.js';

export default {
  id: 'sparks', mood: 'party', sound: true, flashes: true,
  defaults: { hot: [255, 200, 110], flame: [255, 80, 5], ash: [110, 4, 0], bed: [70, 6, 0], seed: 77 },
  colors(time, settings, sound) {
    const pokes = sound.beats.filter(beat => beat.age < LASTS_S).map(beat => pokeOf(beat, settings));
    const cooling = [[0, settings.ash], [0.35, settings.flame], [1, settings.hot]];
    return paintBy(settings, (height, angle, place, number) => {
      // The bed of the fire glows with the bass, brightest at the foot.
      const colour = shade(settings.bed, sound.bass * (1 - rise(height, 0, 0.45)) * chanceOf(number + 3));
      for (const poke of pokes) {
        const heat = heatOf(poke, place, number);
        if (heat > 0.01) addTo(colour, ramp(cooling, heat), Math.min(1, 0.25 + heat) * rise(heat, 0, 0.15));
      }
      return colour;
    });
  },
};

const LASTS_S = 4;
/** Where a beat strikes, how many sparks it throws, and how far. */
function pokeOf({ number, age, strength, high }, settings) {
  const { point } = somewhere(Random(settings.seed * 100 + number), 2 + 10 * high, 12 + 11 * high);
  return { number, age, strength, point, share: 0.25 + 0.4 * strength, reach: 2.2 + 2.6 * strength };
}
/** What is left of the spark on one LED, 0 to 1; most get none. */
function heatOf({ number, age, strength, point, share, reach }, place, led) {
  const own = 131 * led + 17 * number;
  const away = distance(place, point);
  if (away > 2 * reach || chanceOf(own) > share * Math.exp(-((away / reach) ** 2))) return 0;
  const flies_s = away / 90; // it takes a moment to get there
  const cools_s = 0.35 + 1.1 * chanceOf(own + 1) ** 2;
  return (0.6 + 0.4 * strength) * decay(age - flies_s, cools_s) * rise(age - flies_s, -0.03, 0.03);
}
