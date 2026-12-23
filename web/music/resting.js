/* What an effect gets while it is quiet: a soft made-up sound, so that the tree does
 * not go dark between two songs, but breathes on until there is something to hear.
 */
import { chanceOf } from '../effects/helpers.js';

const STROKE_EVERY_S = 1.8;
const COMES_S = 1.2; // so slowly it comes in
const GOES_S = 0.15; // and so quickly it makes way

const wave = (time, seconds, shift) => 0.5 + 0.5 * Math.sin((2 * Math.PI * time) / seconds + shift);

/** How loud a pitch is, 0 to 1: `high` goes from 0 for the bass to 1 for the treble. */
const loudnessOf = (time, high) => 0.12 + 0.2 * wave(time, 5.3, 4 * high) * wave(time, 13, 1 - 5 * high);

/** Returns rest(time, lasts_s, isQuiet): { loudnessOf(high), stroke }, `stroke` { strength, high } if there is one just
 * now, or null. */
export function openResting() {
  let share = 0;
  let strokes = 0;
  return (time, lasts_s, isQuiet) => {
    const step = lasts_s / (isQuiet ? COMES_S : -GOES_S);
    share = Math.min(1, Math.max(0, share + step));
    const number = Math.floor(time / STROKE_EVERY_S);
    const isStroke = number > strokes && share === 1;
    strokes = number;
    return {
      loudnessOf: high => share * loudnessOf(time, high),
      stroke: isStroke ? { strength: 0.45 + 0.2 * chanceOf(number), high: chanceOf(number + 0.5) } : null,
    };
  };
}
