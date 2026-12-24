/* The entries of the timetable below each other, and how one begins. */
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { button, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { treeName } from '../../ui/names.js';
import { EVERY_DAY, daysText, everyText, percent, playText } from './words.js';

/** To begin with: calm in the morning, the favourites in the evening, dim lights at night. */
const USUAL = [
  { days: EVERY_DAY, start: '07:00', play: { group: 'g-calm' }, every_min: 10, brightness: 70 },
  { days: EVERY_DAY, start: '16:00', play: { group: 'favourites' }, every_min: 3, brightness: 100 },
  { days: EVERY_DAY, start: '22:00', play: { group: 'g-night' }, every_min: 30, brightness: 40 },
];
/** The effects of a group that there still are. */
const usableIn = group => group?.shows.filter(id => find(id)) ?? [];

function slotButton(props, slot, groups, text) {
  const { start, play } = slot;
  return el(
    'button',
    { type: 'button', ...props },
    el('time', {}, start),
    el('b', {}, playText(play, groups)),
    el('span', {}, text),
  );
}
/** Its days, how bright, and how often it changes. */
function detailsOf({ days, play, brightness, every_min: every }) {
  const details = [daysText(days), play && percent(brightness), play?.group && everyText(every)];
  return details.filter(Boolean).join(' · ');
}
/** All of an entry in a line, for telling somebody how it is now. */
export const slotLine = (slot, groups) => [slot.start, playText(slot.play, groups), detailsOf(slot)].join(' · ');
/** One entry. `isNow`: it is what the tree shows at this moment. */
export function slotRow(slot, { groups, isNow, onclick }) {
  const { play } = slot;
  const row = slotButton({ className: 'item slot', onclick }, slot, groups, detailsOf(slot));
  if (isNow) row.append(el('em', {}, t('timetable.now')));
  const group = play?.group && groups.find(one => one.id === play.group);
  if (play?.group && !usableIn(group).length) row.append(el('span', { className: 'hint' }, t('timetable.empty')));
  return row;
}
/** The entry that somebody left without saving it. */
export const unfinishedRow = (slot, { groups, onclick }) =>
  slotButton({ className: 'item slot unfinished', onclick }, slot, groups, t('timetable.unfinished'));

/** Without any entry: what it is for, and the ways to begin. `state` is that of the page, `add` the button for a
 * new entry, `aside` the unfinished one or null, and `begin(changes)` sends the first ones. */
export function beginning({ state, add, aside, begin }) {
  const { groups = [], trees = [], tree } = state;
  const hasFavourites = usableIn(groups[0]).length > 1;
  const slots = USUAL.filter(({ play }) => hasFavourites || play.group !== 'favourites');
  const copies = trees
    .filter(other => other.id !== tree && other.timetable)
    .map(({ id }) => button(t('timetable.copy', { name: treeName(trees, id) }), () => begin({ copy: id })));
  const usual = button(t('timetable.usual'), () => begin({ slots }), 'plain main');
  return [
    el('p', { className: 'lead' }, t('timetable.what')),
    el('div', { className: 'row' }, usual, ...copies, add),
    aside,
    el('p', { className: 'note' }, t(hasFavourites ? 'timetable.usual_note' : 'timetable.usual_calm')),
  ];
}
