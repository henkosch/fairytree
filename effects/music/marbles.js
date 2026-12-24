/* A marble run winds round the tree. Every beat lets one go: a deep one is shot up
 * from the foot, a high one rolls down from the tip, and what they brush against
 * glimmers behind them.
 */
import {
  TAU, blank, chanceOf, decay, glow, lighter, pick, placesOf, rise, settle, spiral, turned,
} from '../helpers.js';

export default {
  id: 'marbles', mood: 'party', sound: true,
  defaults: {
    night: [0, 3, 10],
    deep_1: [255, 40, 5], deep_2: [255, 0, 100], deep_3: [255, 120, 8], high_1: [0, 210, 255], high_2: [90, 60, 255],
    seed: 31,
  },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    for (const beat of sound.beats) {
      if (beat.strength > STRONG && beat.age < LASTS_S) paintMarble(picture, places, beat, settings);
    }
    return settle(picture);
  },
};

const STRONG = 0.45; // what is weaker lets none go
const LASTS_S = 2.8;
const TURNS = 3;
const PACE = 15; // LED spacings a second
const HIGH = 0.65; // from here on a beat is a snare or a bell, and no drum
const TAIL = 7; // LED spacings
function paintMarble(picture, places, { number, age, strength, high }, settings) {
  const run = spiral(TURNS);
  const isHigh = high > HIGH;
  const colour = isHigh
    ? pick([settings.high_1, settings.high_2], number)
    : pick([settings.deep_1, settings.deep_2, settings.deep_3], number);
  const own = chanceOf(settings.seed * 100 + number);
  const rolled = PACE * age * (0.85 + 0.3 * own);
  // Each has a lane of its own: the same run, turned round the trunk.
  const where = way => turned(run.at(isHigh ? run.length - way : way, 0.2), TAU * own);
  const light = (0.2 + 0.8 * strength) * (1 - rise(age, LASTS_S - 1.4, LASTS_S));
  for (let back = 1.5; back < Math.min(TAIL, rolled); back += 1.5) {
    glow(picture, places, where(rolled - back), 0.8, colour, 0.4 * light * decay(back, 3));
  }
  glow(picture, places, where(rolled), 0.8 + 0.6 * strength, lighter(colour, 0.12), 1.3 * light);
}
