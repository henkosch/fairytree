/* What the timetable says, as plain functions of the time: easy to test with
 * any clock. A slot lasts until the next one starts, however many days that is.
 *
 *   { id, days: [1..7], start: '22:00', play, every_min, brightness }
 *
 *   days        Monday is 1
 *   play        { group: id }, { show: id }, or null for lights off
 *   every_min   how often a group changes; 0: one of it, all the time
 *   brightness  5..100, in percent
 */
const WEEK = 7, MINUTE_MS = 60e3;
const MOST_SLOTS = 100, LONGEST_ID = 100;
const isTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const isId = value => typeof value === 'string' && value.length > 0 && value.length <= LONGEST_ID;
const isWhole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const areDays = days => Array.isArray(days) && days.length > 0 && days.every(day => isWhole(day, 1, WEEK));

const isPlay = play => play === null || isId(play.group) || isId(play.show);

/** What a slot plays, with nothing else in it. */
function cleanPlay(play) {
  if (play === null) return null;
  return isId(play.group) ? { group: play.group } : { show: play.show };
}
/** A slot with nothing else in it, null if it makes no sense. */
function cleanSlot(slot, i) {
  const { id, days, start, play = null, every_min = 3, brightness = 100 } = slot || {};
  const isFine = areDays(days) && isTime(start) && isPlay(play);
  if (!isFine || !isWhole(every_min, 0, 1440) || !isWhole(brightness, 5, 100)) return null;
  const itsId = isId(id) ? id : `s-${i}-${Math.random().toString(36).slice(2, 8)}`;
  return { id: itsId, days: [...new Set(days)].sort(), start, play: cleanPlay(play), every_min, brightness };
}
/** The slots in order; null if something makes no sense. */
export function cleanSlots(slots) {
  if (!Array.isArray(slots) || slots.length > MOST_SLOTS) return null;
  const clean = slots.map(cleanSlot);
  if (clean.includes(null) || new Set(clean.map(slot => slot.id)).size < clean.length) return null;
  return clean.sort((a, b) => Number(a.start > b.start) - Number(a.start < b.start));
}

export const isSameSlot = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const GONE = 'gone';
/** Whoever changes a slot, or removes it, says how it `was` when they opened it. Null if it is still so, or already
 * as they want it: `wanted`, left out if it is to be gone. Otherwise somebody else was faster, and it is { now }: how it
 * is now, null if there is none any more. */
export function meanwhile(slots, was, wanted = GONE) {
  const now = slots.find(slot => slot.id === was?.id) ?? null;
  const [before, after] = [was, wanted].map(slot => slot && cleanSlot(slot));
  const isAsWanted = now ? isSameSlot(now, after) : wanted === GONE;
  return isAsWanted || (now && isSameSlot(now, before)) ? null : { now };
}

const offsetAt = ms => new Date(ms).getTimezoneOffset();
/** When a slot starts on a day (`day` days after the one of `today`), in ms, in the computer's local
 * time. A start in the hour that summer time leaves out comes when the clock jumps over it, and in the
 * hour that comes twice it is the first one. */
function startOn(slot, today, day) {
  const [hour, minute] = slot.start.split(':').map(Number);
  const when = new Date(today.getFullYear(), today.getMonth(), today.getDate() + day, hour, minute);
  let at = when.getTime();
  const isLeftOut = when.getHours() !== hour || when.getMinutes() !== minute;
  if (isLeftOut) while (offsetAt(at - MINUTE_MS) === offsetAt(at)) at -= MINUTE_MS;
  return at;
}
/** Every start of the week before and after a moment: [{ slot, at }]. */
function startsAround(slots, moment) {
  const today = new Date(moment), starts = [];
  for (let day = -WEEK; day <= WEEK; day++) {
    // At noon, for at midnight the clock may be moved, too.
    const weekday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + day, 12).getDay() || WEEK;
    for (const slot of slots) if (slot.days.includes(weekday)) starts.push({ slot, at: startOn(slot, today, day) });
  }
  return starts;
}

/** What is on at a moment: { slot, at, next: { slot, at } }, `at` being when
 * each starts, in ms. Null without any slot. Of two that start together the
 * later one in the list counts. */
export function slotAt(slots, moment) {
  let current = null, next = null;
  for (const start of startsAround(slots, moment)) {
    if (start.at <= moment) {
      if (!current || start.at >= current.at) current = start;
    } else if (!next || start.at <= next.at) next = start;
  }
  return current && { ...current, next };
}
