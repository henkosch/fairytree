import { mod } from '../lib/math.js';
import { allLeds, bulbId, geo, onNewTree } from '../lib/tree.js';

// The scan pattern: every LED of all strings blinks its own number, so a
// phone video from a few places can find where each LED is in the room.
// A cycle starts with four slots, on, off, on, off, to find the start. Then
// come as many bits as the number of LEDs needs, and one for parity, each
// followed by its opposite so the camera's changing exposure does not matter.
export const SCAN = { slot_s: 0.25, level: [80, 80, 80] };

/** The code for a number of LEDs: its bits, the slots of a cycle, and every LED's bits. */
export function codeFor(count) {
  const numberBits = Math.max(1, Math.ceil(Math.log2(count))), bits = numberBits + 1;
  const codes = Array.from({ length: count }, (_, id) => {
    const number = Array.from({ length: numberBits }, (_, b) => (id >> b) & 1);
    return [...number, number.reduce((a, b) => a ^ b, 0)];
  });
  return { bits, slots: 4 + 2 * bits, codes };
}
/** Whether an LED is lit in a slot of the cycle. */
export function litIn(code, id, slot) {
  if (slot < 4) return slot % 2 === 0;
  return code.codes[id][(slot - 4) >> 1] === (slot % 2 === 0 ? 1 : 0);
}

let code;              // of the tree in use
const makeCode = () => { code = codeFor(allLeds.length); };
makeCode();
onNewTree(makeCode);

// Marking the turns by hand: one bright LED, the marks set before it, the
// first LED in green, and the rest of the string faint, to see where it runs.
function mark(p) {
  const [string, at] = p.point, marks = p.marks?.[p.string - 1] || [];
  return geo(p).map((_, i) => {
    if (p.string === string && i === at) return [255, 255, 255];
    if (marks.includes(i)) return [120, 60, 0];
    if (p.string !== string) return [0, 0, 0];
    return i === 0 ? [0, 60, 0] : [0, 0, 7];
  });
}

function scan(t, p) {
  if (p.point) return mark(p);
  const slot = mod(Math.floor(t / p.slot_s), code.slots);
  return geo(p).map((_, i) => (litIn(code, bulbId(p, i), slot) ? p.level.slice() : [0, 0, 0]));
}

export default {
  id: 'scan',
  defaults: SCAN,          // and { point: [string, LED], marks: [[LED, ...], ...] } for marking
  colors: scan,
};
