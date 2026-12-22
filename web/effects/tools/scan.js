import { mod } from '../lib/math.js';
import { allLeds, bulbId, geo, onNewTree } from '../lib/tree.js';

// The scan pattern: every LED of all strings blinks its own number, so a
// phone video from a few places can find where each LED is in the room.
// A cycle starts with four slots, on, off, on, off, to find the start. Then
// come as many bits as the number of LEDs needs, and one for parity, each
// followed by its opposite so the camera's changing exposure does not matter.
// It runs on the PC's clock, so the strings' players stay in step.
export const SCAN = { slot_s: 0.25, level: [80, 80, 80] };
/** The code of the tree in use: its bits, the slots of a cycle, and every LED's bits. */
export let SCAN_BITS, SCAN_SLOTS, scanCodes;
function makeCodes() {
  const numberBits = Math.max(1, Math.ceil(Math.log2(allLeds.length)));
  SCAN_BITS = numberBits + 1;
  SCAN_SLOTS = 4 + 2 * SCAN_BITS;
  scanCodes = allLeds.map((_, id) => {
    const bits = Array.from({ length: numberBits }, (_, b) => (id >> b) & 1);
    return [...bits, bits.reduce((a, b) => a ^ b, 0)];
  });
}
makeCodes();
onNewTree(makeCodes);
/** Whether LED i of a string is lit at a time, in seconds. */
export function scanLit(time, string, i, slotS = SCAN.slot_s) {
  const slot = mod(Math.floor(time / slotS), SCAN_SLOTS);
  if (slot < 4) return slot % 2 === 0;
  const bit = scanCodes[bulbId({ string }, i)][(slot - 4) >> 1];
  return (slot - 4) % 2 === 0 ? bit === 1 : bit === 0;
}
function scan(t, p) {
  const now = Date.now() / 1000;
  return geo(p).map((_, i) => (scanLit(now, p.string, i, p.slot_s) ? p.level.slice() : [0, 0, 0]));
}

export default {
  id: 'scan',
  defaults: SCAN,
  colors: scan,
};
