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
const DAY = 7, MINUTE_MS = 60e3;
const offset = ms => new Date(+ms).getTimezoneOffset();
const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isId = v => typeof v === 'string' && v.length > 0 && v.length <= 100;
const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;

/** The slots in order, with nothing else in them; null if something makes no sense. */
export function cleanSlots(slots) {
  if (!Array.isArray(slots) || slots.length > 100) return null;
  const out = slots.map((s, i) => {
    const { id, days, start, play = null, every_min = 3, brightness = 100 } = s || {};
    const plays = play === null ? null : isId(play?.group) ? { group: play.group } : isId(play?.show) ? { show: play.show } : undefined;
    const fine = Array.isArray(days) && days.length && days.every(d => whole(d, 1, DAY)) && isTime(start) && plays !== undefined && whole(every_min, 0, 1440) && whole(brightness, 5, 100);
    return fine ? { id: isId(id) ? id : `s-${i}-${Math.random().toString(36).slice(2, 8)}`, days: [...new Set(days)].sort(), start, play: plays, every_min, brightness } : null;
  });
  return out.includes(null) || new Set(out.map(s => s.id)).size < out.length ? null : out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** Every start from `from` to `to` days around the day of `at` (ms), in the
 * computer's local time. A start in the hour that summer time leaves out comes
 * when the clock jumps over it, and in the hour that comes twice it is the first one. */
function starts(slots, at, from, to) {
  const today = new Date(at), out = [];
  for (let d = from; d <= to; d++) for (const slot of slots) {
    const [h, m] = slot.start.split(':').map(Number), when = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, h, m);
    if (when.getHours() !== h || when.getMinutes() !== m) while (offset(when - MINUTE_MS) === offset(when)) when.setTime(when - MINUTE_MS);
    // The weekday of the date asked for: at midnight the clock may be moved, too.
    const weekday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, 12).getDay() || DAY;
    if (slot.days.includes(weekday)) out.push({ slot, at: when.getTime() });
  }
  return out;
}

/** What is on at a moment: { slot, at, next: { slot, at } }, `at` being when
 * each starts, in ms. Null without any slot. Of two that start together the
 * later one in the list counts. */
export function slotAt(slots, moment) {
  let now = null, next = null;
  for (const s of starts(slots, moment, -DAY, DAY)) {
    if (s.at <= moment) { if (!now || s.at >= now.at) now = s; } else if (!next || s.at <= next.at) next = s;
  }
  return now && { ...now, next };
}
