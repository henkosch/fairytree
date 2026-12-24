/* Laser blades snap round the tree in opposite directions, a step on every
 * beat, and flare white where they cross.
 */
import {
  TAU, addTo, beatAt, bell, clamp, decay, mod, paintBy, pulse, radiusAt, rise, smooth, turnBy, wide,
} from '../helpers.js';

export default {
  id: 'lasers',
  mood: 'party',
  flashes: true,
  defaults: {
    bpm: 112,
    colour_1: [0, 215, 255],          // the two pairs of blades
    colour_2: [255, 0, 130],
    width_leds: 0.7,
    seed: 933,
  },
  colors(time, settings) {
    const beats = beatAt(time, settings), { turned, speed } = dance(beats);
    const lean = 1.5 * Math.sin(0.33 * time), width = wide(settings.width_leds);
    const strength = 0.75 + 0.45 * pulse(beats, 2.5);
    return paintBy(settings, (height, angle, { z }) => {
      const leaning = lean * (height - 0.5), radius = Math.max(radiusAt(z), 2.2);
      const first = pairOfBlades(turnBy(angle, turned + leaning), radius, width, speed);
      const second = pairOfBlades(-turnBy(angle, 0.6 - turned - leaning), radius, width, speed);
      const colour = [0, 0, 5];
      addTo(colour, settings.colour_1, first * strength);
      addTo(colour, settings.colour_2, second * strength);
      addTo(colour, [255, 255, 255], 0.9 * smooth(clamp(1.6 * first * second, 0, 1)));
      return colour;
    });
  },
};

/** Two blades, opposite each other, each drawing a glow behind it while it moves.
 * `ahead` is how far a place is in front of the first one, as an angle. */
function pairOfBlades(ahead, radius, width, speed) {
  let strength = 0;
  for (const blade of [0, Math.PI]) {
    const behind = -turnBy(ahead, blade) * radius;                         // in LED spacings
    const glow = 0.4 * speed * decay(behind, 2) * (1 - Math.exp(-Math.max(0, behind)));
    strength += bell(behind, width) + glow;
  }
  return Math.min(1.2, strength);
}

const STEP = TAU / 8, PHRASE = 8;                                          // eight steps round, eight beats a phrase
/** Where the blades have got to, and how fast they go: they snap a step on every beat and
 * rest for a quarter of it. The last two beats of a phrase are double steps. */
function dance(beats) {
  const beat = Math.floor(beats), since = beats - beat, moving = since / 0.75;
  const steps = stepsBefore(beat) + (stepsBefore(beat + 1) - stepsBefore(beat)) * rise(moving, 0, 1);
  const isDouble = mod(beat, PHRASE) >= 6, speed = moving < 1 ? 4 * moving * (1 - moving) : 0;
  return { turned: STEP * steps, speed: speed * (isDouble ? 1.6 : 1) };
}
/** How many steps the blades have made when a beat begins: ten in a phrase of eight. */
function stepsBefore(beat) {
  const phrase = Math.floor(beat / PHRASE), inPhrase = mod(beat, PHRASE);
  return 10 * phrase + inPhrase + Math.max(0, inPhrase - 6);
}
