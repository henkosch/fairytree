/* Numbers that tell how an effect looks without looking: used by
 * tools/check.js and the tests. A frame here is one row of numbers: r, g, b of
 * the first LED, of the second, and so on.
 */
import livingRoom from '../../shared/trees/living_room.js';
import naturalTree from '../../shared/trees/natural.js';

export { contrast, flips, light, movement } from '../../shared/measure.js';

const MOST_LEDS = 10000;
/** A tree from its name: 'living' is the scanned one, '3x100' is three strings
 * of 100 LEDs, '100+300' one of 100 and one of 300. */
export function treeOf(name) {
  if (name === 'living') return livingRoom;
  const leds = name.split('+').flatMap(part => {
    const [, strings = 1, each = 0] = (/^(?:(\d+)x)?(\d+)$/.exec(part) ?? []).map(number => number && Number(number));
    const isTree = strings > 0 && each > 0 && strings * each <= MOST_LEDS;
    if (!isTree) throw new Error(`no such tree: ${name}; give for example 3x100, 100+300 or living`);
    return Array(strings).fill(each);
  });
  return naturalTree({ leds });
}

/** Whether every number of a frame is a whole one from 0 to 255, and all LEDs are there. */
export const proper = (frame, leds) =>
  frame.length === 3 * leds && frame.every(value => Number.isInteger(value) && value >= 0 && value <= 255);

const CLEARLY = 0.1; // of full light, as the eye sees it
/** How bright the whole tree looks, 0 to 1: the eye sees green best, and blue hardly. */
function brightnessOf(frame) {
  let sum = 0;
  for (let i = 0; i < frame.length; i += 3) {
    sum += 0.2126 * frame[i] + 0.7152 * frame[i + 1] + 0.0722 * frame[i + 2];
  }
  return sum / (frame.length / 3) / 255;
}
/** The most flashes of the whole tree in any second: it gets clearly brighter and
 * darker again. More than three can harm people with photosensitive epilepsy. */
export function flashes(frames, fps) {
  const turns = []; // the frames in which it had clearly turned from brighter to darker, or back
  let extreme = 0; // the brightest or darkest since the last turn
  let isRising = true;
  frames.forEach((frame, number) => {
    const level = brightnessOf(frame);
    const goesOn = isRising ? level > extreme : level < extreme;
    if (goesOn) extreme = level;
    else if (Math.abs(level - extreme) >= CLEARLY) {
      turns.push(number);
      isRising = !isRising;
      extreme = level;
    }
  });
  const turnsFrom = begin => turns.filter(number => number >= begin && number < begin + fps).length;
  return Math.max(0, ...turns.map(turnsFrom)) / 2; // up and down again is one flash
}

/** The deepest fall of an LED colour from one frame to the next, if it loses more than half: a light that
 * is cut off. */
export function cut(frames) {
  let deepest = 0;
  for (let number = 1; number < frames.length; number++) {
    frames[number].forEach((value, i) => {
      const before = frames[number - 1][i];
      if (value < 0.5 * before) deepest = Math.max(deepest, before - value);
    });
  }
  return deepest;
}
