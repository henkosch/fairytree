import { N, mod } from '../lib/math.js';
import { onSecond } from '../lib/tree.js';

// The scan pattern: every LED of both strings blinks its own number, so a
// phone video from a few places can find where each LED is in the room.
// A cycle is 24 slots: on, off, on, off to find the start, then ten bits
// (nine for the number, one parity), each followed by its opposite so the
// camera's changing exposure does not matter. It runs on the PC's clock,
// so the two strings' players stay in step.
export const SCAN = { slot_s: 0.25, level: [80, 80, 80] };
export const SCAN_BITS = 10, SCAN_SLOTS = 4 + 2 * SCAN_BITS;
function scanCode(id) {
  const bits = [];
  for (let b = 0; b < SCAN_BITS - 1; b++) bits.push((id >> b) & 1);
  bits.push(bits.reduce((a, b) => a ^ b, 0));
  return bits;
}
export const scanCodes = Array.from({ length: 2 * N }, (_, id) => scanCode(id));
/** Whether LED i of a string is lit at a time, in seconds. */
export function scanLit(time, string, i, slotS = SCAN.slot_s) {
  const slot = mod(Math.floor(time / slotS), SCAN_SLOTS);
  if (slot < 4) return slot % 2 === 0;
  const bit = scanCodes[(string - 1) * N + i][(slot - 4) >> 1];
  return (slot - 4) % 2 === 0 ? bit === 1 : bit === 0;
}
function scan(t, p) {
  const now = Date.now() / 1000, string = p.string || 1;
  return Array.from({ length: N }, (_, i) => (scanLit(now, string, i, p.slot_s) ? p.level.slice() : [0, 0, 0]));
}

export default {
  id: 'scan',
  defaults: SCAN,
  colors: scan,
  second: onSecond,
};
