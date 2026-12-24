/* The scan pattern: every LED of all strings blinks its own number, so a phone
 * video from a few places can find where each LED is in the room.
 * A cycle starts with four slots, on, off, on, off, to find the start. Then come
 * as many bits as the number of LEDs needs, and one for parity, each followed by
 * its opposite, so the camera's changing exposure does not matter.
 */
import { allLeds, bulbId, mod, placesOf } from '../helpers.js';
import { keep } from '../engine/lib/keep.js';

export const SCAN = { slot_s: 0.25, level: [80, 80, 80] };
export default {
  id: 'scan',
  measuring: true,
  defaults: SCAN,                     // and `point` and `marks` for marking by hand
  colors(time, settings) {
    if (settings.point) return marking(settings);
    const code = codeNow(), slot = mod(Math.floor(time / settings.slot_s), code.slots);
    return placesOf(settings).map((_, index) => {
      const isLit = litIn(code, bulbId(settings, index), slot);
      return isLit ? [...settings.level] : [0, 0, 0];
    });
  },
};

const START_SLOTS = 4;
/** The code for a number of LEDs: how many `bits` it has, how many `slots` a cycle takes, and
 * the bits of every LED (`codes`). */
export function codeFor(count) {
  const numberBits = Math.max(1, Math.ceil(Math.log2(count))), bits = numberBits + 1;
  const codes = Array.from({ length: count }, (_, number) => {
    const own = Array.from({ length: numberBits }, (__, bit) => (number >> bit) & 1);
    const parity = own.reduce((one, other) => one ^ other, 0);
    return [...own, parity];
  });
  return { bits, slots: START_SLOTS + 2 * bits, codes };
}
/** Whether an LED is lit in a slot of the cycle. */
export function litIn({ codes }, number, slot) {
  const isFirstOfTwo = slot % 2 === 0;                       // the second slot of a bit shows its opposite
  if (slot < START_SLOTS) return isFirstOfTwo;
  const isOne = codes[number][(slot - START_SLOTS) >> 1] === 1;
  return isOne === isFirstOfTwo;
}
/** That of the tree in use. */
const codeNow = () => keep(allLeds, 'scan code', () => codeFor(allLeds.length));

/** Marking the turns by hand: one bright LED (`point`: [string, LED]), the marks set before
 * it (`marks`: a list of LEDs for each string), and faint the rest of its string, from the
 * green first LED on, to see where it runs. */
function marking(settings) {
  const [string, led] = settings.point, isItsString = settings.string === string;
  const marks = settings.marks?.[settings.string - 1] ?? [];
  return placesOf(settings).map((_, index) => {
    if (isItsString && index === led) return [255, 255, 255];
    if (marks.includes(index)) return [120, 60, 0];
    if (!isItsString) return [0, 0, 0];
    return index === 0 ? [0, 60, 0] : [0, 0, 7];
  });
}
