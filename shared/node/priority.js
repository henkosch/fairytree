/* Frames must leave on time, whatever else the computer is doing: with two cores
 * and six busy programs a player at the usual priority drew 51 of 300 frames, one
 * class higher 287 (measured 2026-12-22).
 */
import os from 'node:os';

const { PRIORITY_LOW, PRIORITY_ABOVE_NORMAL } = os.constants.priority;

/** Puts this process ahead of the usual programs. Windows allows it (and starts
 * scheduled tasks below normal, so there it is needed most); Linux usually
 * refuses, and the service file does it. Who started us at the very lowest
 * priority (nice -n 19) meant it: tests must not push the real tree aside. */
export function goFirst() {
  try {
    if (os.getPriority() < PRIORITY_LOW) os.setPriority(PRIORITY_ABOVE_NORMAL);
  } catch (e) { /* refused */ }
}
function setPriority(pid, priority) {
  try {
    os.setPriority(pid, priority);
  } catch (e) { /* already over, or refused */ }
}
/** For heavy work that has time, such as converting a video. */
export const goLast = pid => setPriority(pid, PRIORITY_LOW);
/** For a process that works for this one, and is waited for: as important as we are. */
export const goAlong = pid => setPriority(pid, os.getPriority());
