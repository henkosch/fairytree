/* Whoever switches the lights on at night must not be dazzled. */
import { slotAt } from './timetable.js';

const HOUR_MS = 3600e3;
/** Up to this brightness it is a quiet hour. */
export const DIM = 40;
/** If the timetable knows no dim slot. */
const NIGHT_LIGHT = 30;
const EVENING = 22, MORNING = 6;         // o'clock
/** What was dark at night counts as night for a while longer: somebody may still be asleep. */
const LATEST = 8;
const LONGEST_MS = 12 * HOUR_MS;

/** Since when the lights have been off by the timetable, if they are now and `since` is when this slot began. */
function offSince(slots, since) {
  let first = since;
  // Several slots in a row may have the lights off.
  while (since - first < LONGEST_MS) {
    const before = slotAt(slots, first - 1);
    if (!before || before.slot.play) break;
    first = before.at;
  }
  return first;
}
/** While the timetable has the lights off, since this slot began at `since`: whether it is night at this moment,
 * or has been dark since the night. */
export function isNight(slots, since, moment) {
  const hour = new Date(moment).getHours();
  if (hour >= EVENING || hour < MORNING) return true;
  return hour < LATEST && offSince(slots, since) < new Date(moment).setHours(MORNING, 0, 0, 0);
}
/** The brightness for somebody who wants light then: that of the brightest dim slot. */
export function nightBrightness(slots) {
  const dim = slots.filter(slot => slot.play && slot.brightness <= DIM).map(slot => slot.brightness);
  return dim.length ? Math.max(...dim) : NIGHT_LIGHT;
}
