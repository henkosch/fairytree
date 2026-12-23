/* The bass drop: rings climb the tree faster and faster, then one beat of
 * darkness, a burst of white gold, and a shock wave on every beat after it.
 */
import {
  Random, TAU, ZTOP, addTo, beatAt, bell, blank, cycle, decay, distance, mix, mod, onSurface, onTrunk, paintBy,
  placesOf, rise, settle, shade,
} from '../helpers.js';

export default {
  id: 'bass_drop',
  mood: 'party',
  flashes: true,
  defaults: {
    bpm: 122,
    build: [90, 10, 255],             // the rings at first; towards the end they get hot
    hot: [255, 0, 95], cold: [0, 190, 255],                  // the waves, by turns
    burst: [255, 205, 120],
    seed: 922,
  },
  colors(time, settings) {
    const { round, age: beat } = cycle(beatAt(time, settings), ROUND);
    if (beat < DARK) return climbingRings(beat, settings);
    const places = placesOf(settings), picture = blank(settings, [3, 0, 8]), latest = Math.floor(beat);
    for (let number = Math.max(DROP, latest - 3); number <= latest; number++) {
      paintWave(picture, places, wave(number, round, settings), beat - number);
    }
    return settle(picture);
  },
};

/** The beats of a round: at which it gets dark, and at which the bass drops. */
const DARK = 15, DROP = 16, ROUND = 32;

const RING = 0.11 * Math.SQRT1_2;     // how thick a ring is: less than a tenth of the way to the next
function climbingRings(beat, settings) {
  const tense = beat / DARK, colour = mix(settings.build, settings.hot, tense);
  const strength = (0.5 + 0.5 * tense) * (1 - rise(beat, DARK - 0.4, DARK));
  const climbed = 0.35 * beat + 0.038 * beat ** 2;           // in rings; faster and faster
  return paintBy(settings, height => {
    // One and a half rings fit on the tree. Under each a glow, which begins a little below it.
    const ahead = mod(1.5 * height - climbed, 1), behind = 1 - ahead;
    const glow = 0.5 * behind * decay(behind, 0.25) * (1 - decay(behind, 0.05));
    return shade(colour, strength * (bell(Math.min(ahead, behind), RING) + glow));
  });
}

/** Where the wave of a beat begins, how far and how bright it gets. The first, from inside the tree, is the largest. */
function wave(number, round, settings) {
  if (number === DROP) return { point: onTrunk(0.45 * ZTOP), reach: 13, power: 1.5, colour: settings.burst };
  const chance = Random(settings.seed * 1000 + round * 64 + number);
  const point = onSurface(chance.uniform(0, TAU), ZTOP * chance.uniform(0.1, 0.6));
  return { point, reach: 10.5, power: 1.1, colour: number % 2 ? settings.hot : settings.cold };
}
const WHITE = [255, 240, 225];
/** It bursts out, slows down and fills with a glow behind its edge. `age` in beats. */
function paintWave(picture, places, { point, reach, power, colour }, age) {
  const front = reach * (1 - decay(age, 1 / 1.1)) + 1.2 * age;                         // most of the way in two beats
  const strength = power * rise(age, 0, 0.12) * (1 - rise(age, 1, 3.6));
  places.forEach((place, index) => {
    const behind = front - distance(place, point), edge = bell(behind, 1.2);           // below 0: not here yet
    addTo(picture[index], colour, strength * (0.75 * edge + 0.5 * decay(behind, 3.2)));
    addTo(picture[index], WHITE, strength * 0.4 * edge * decay(age, 1 / 1.4));             // white only at first
  });
}
