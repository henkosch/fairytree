/* The entries of the timetable in words. An entry is a slot of the state
 * (docs/api/openapi.json): { id, days, start, play, every_min, brightness }.
 */
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { t } from '../../ui/i18n.js';
import { groupName, titleOf } from '../../ui/names.js';

export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [6, 7];

/** Day 1 is Monday; `length` is 'short' or 'long'. */
export function weekday(day, length) {
  const oneOfThem = new Date(2024, 0, day); // that year began on a Monday
  return oneOfThem.toLocaleDateString(document.documentElement.lang, { weekday: length });
}
export function daysText(days) {
  const is = others => days.join() === others.join();
  if (is(EVERY_DAY)) return t('timetable.every_day');
  if (is(WORKDAYS)) return t('timetable.workdays');
  if (is(WEEKEND)) return t('timetable.weekend');
  return days.map(day => weekday(day, 'short')).join(', ');
}
export const percent = n => t('lights.percent', { n });
/** How often a group changes. */
export const everyText = minutes => (minutes ? t('timetable.every', { n: minutes }) : t('timetable.one'));
/** What an entry plays: { show }, { group }, or null for the dark. */
export function playText(play, groups) {
  if (!play) return t('lights.dark');
  if (play.show) return find(play.show) ? titleOf(play.show) : t('groups.gone');
  const group = groups.find(one => one.id === play.group);
  return group ? groupName(group) : t('groups.gone');
}
