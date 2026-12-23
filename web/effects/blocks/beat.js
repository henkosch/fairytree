/* The pulse of a tune: every beat the light jumps up and sinks back, strongest
 * on the first of four. As a mask it makes the layers below dance.
 * At most 116 beats a minute, and only one beat in a recipe: a tree flashing
 * more than three times a second can harm some people.
 */
import { ZTOP, beatAt, bell, chanceOf, decay, distance, mod, onTrunk, rise, soft } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { crests, hit } from '../lib/curves.js';
import { choice, colors, number } from './settings.js';

export default {
  id: 'beat', blend: 'mask', strength: 0.8,
  settings: [
    colors('#ff1e6e', '#7828ff'),
    number('bpm', 50, 116, 1, 108),
    choice('shape', ['whole', 'up', 'out', 'sides']),
    number('linger', 0, 1, 0.05, 0.4),
  ],
  paint(time, settings, canvas) {
    const beats = beatAt(time, settings), latest = Math.floor(beats), { lasts, lightOf } = SHAPES[settings.shape];
    for (let beat = latest - lasts; beat <= latest; beat++) {
      const lightAt = lightOf(beat, beats - beat, settings), accent = ACCENTS[mod(beat, 4)];
      const bar = Math.floor(beat / 4), colour = pick(settings.colors, settings.shape === 'sides' ? beat : bar);
      canvas.places.forEach((place, index) => {
        const light = accent * lightAt(place);
        if (light <= 0.003) return;
        // Bulbs answer a beat more or less eagerly, each time others.
        const eager = 0.65 + 0.35 * chanceOf(canvas.numberOf(index) * 7 + beat * 1009 + settings.seed);
        canvas.add(index, colour, light * eager);
      });
    }
  },
};
const ACCENTS = [1, 0.7, 0.85, 0.7];

/** How the light of a beat lies on the tree. `lasts`: how many beats later it can still be seen.
 * `lightOf(beat, age, settings)` gives the light of every place, `age` beats after the stroke. */
const SHAPES = {
  whole: { lasts: 2, lightOf: (beat, age, settings) => () => jump(age, settings) },
  // Two sides of the tree and the two between them take turns.
  sides: {
    lasts: 2,
    lightOf(beat, age, settings) {
      const light = jump(age, settings);
      return ({ angle }) => light * crests(Math.cos(2 * angle + Math.PI * beat), 1.5);
    },
  },
  up: { lasts: 4, lightOf: (beat, age, settings) => running(({ z }) => z, ZTOP, age, settings) },
  out: { lasts: 4, lightOf: (beat, age, settings) => running(fromCentre, 18, age, settings) },
};
const CENTRE = onTrunk(0.4 * ZTOP);
const fromCentre = place => distance(place, CENTRE);

/** It has gone out completely before it is forgotten, however long it lingers. */
const jump = (age, { linger }) => hit(age, 3.4 - 2.4 * linger) * (1 - rise(age, 1, 3));
/** A front that runs `far` LED spacings in two and a half beats, with a glow behind it. */
function running(wayTo, far, age, { bpm, linger }) {
  const pace = far / 2.5, width = soft(1.2, 1.4 * pace * bpm / 60), fade = 1 - rise(age, 2.5, 5);
  return place => {
    const behind = pace * age - wayTo(place) - 2 * width, front = bell(behind, width);         // below 0: not here yet
    const glow = (0.1 + 0.7 * linger) * (1 - front) * decay(behind, pace * (0.25 + 0.6 * linger));
    return fade * (front + glow);
  };
}
