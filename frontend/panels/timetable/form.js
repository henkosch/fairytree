/* The form for one entry of the timetable. It writes into the entry at once. */
import { shows } from '../../../effects/engine/catalogue/catalogue.js';
import { button, careful, el, slider } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { groupName, titleOf } from '../../ui/names.js';
import { EVERY_DAY, everyText, percent, weekday } from './words.js';

const OFTEN_MIN = [0, 3, 10, 30, 60];
const DARK = 'off';

const field = (name, input) => el('label', { className: 'field' }, el('span', {}, t(name)), input);
const option = (value, text) => el('option', { value, textContent: text });

function dayButtons(slot) {
  function dayButton(day) {
    const one = button(weekday(day, 'short'), toggle, 'day');
    const mark = () => one.setAttribute('aria-pressed', slot.days.includes(day));
    /** One day at least is left. */
    function toggle() {
      const next = slot.days.includes(day) ? slot.days.filter(other => other !== day) : [...slot.days, day].sort();
      if (next.length) slot.days = next;
      mark();
    }
    one.setAttribute('aria-label', weekday(day, 'long'));
    mark();
    return one;
  }
  const days = el('div', { className: 'days', role: 'group' }, ...EVERY_DAY.map(dayButton));
  days.setAttribute('aria-label', t('timetable.days'));
  return days;
}
/** The choice of what plays; its values are 'group ID', 'show ID' or DARK. `changed()` when it is another one. */
function playChoice(slot, { groups, mayFlash }, changed) {
  const usable = shows().filter(show => mayFlash || !show.flashes);
  const choice = el(
    'select',
    {},
    option(DARK, t('timetable.dark')),
    el('optgroup', { label: t('groups.title') }, ...groups.map(one => option('group ' + one.id, groupName(one)))),
    el('optgroup', { label: t('ui.effects') }, ...usable.map(({ id }) => option('show ' + id, titleOf(id)))),
  );
  const [chosen] = Object.entries(slot.play ?? {});
  choice.value = chosen ? chosen.join(' ') : DARK;
  // A group or profile that is gone: something has to be chosen anew.
  if (choice.selectedIndex < 0) {
    choice.value = 'group favourites';
    slot.play = { group: 'favourites' };
  }
  choice.onchange = () => {
    const [kind, id] = choice.value.split(' ');
    slot.play = kind === DARK ? null : { [kind]: id };
    changed();
  };
  return choice;
}
/** How often a group changes. */
function turnsChoice(slot) {
  const all = [...new Set([...OFTEN_MIN, slot.every_min])].sort((a, b) => a - b);
  const turns = el('select', {}, ...all.map(minutes => option(minutes, everyText(minutes))));
  turns.value = slot.every_min;
  turns.onchange = () => {
    slot.every_min = Number(turns.value);
  };
  return turns;
}

/** `slot` is the entry; `groups` are those of the state. `save()`, `cancel()` and `remove(id)` are what its
 * buttons do. `clash`: why it cannot be saved as it is, null if nothing speaks against it. */
export function slotForm(slot, { groups, mayFlash, clash, save, cancel, remove }) {
  const time = el('input', { type: 'time', value: slot.start, required: true });
  time.oninput = () => {
    slot.start = time.value;
  };
  const play = playChoice(slot, { groups, mayFlash }, fit);
  const turns = field('timetable.changing', turnsChoice(slot));
  const bright = slider(t('lights.brightness'), { min: 5, max: 100, step: 5 }, slot.brightness, percent, value => {
    slot.brightness = value;
  });
  /** Only a group changes, and in the dark there is no brightness. */
  function fit() {
    turns.hidden = !slot.play?.group;
    bright.hidden = !slot.play;
  }
  fit();
  const removeIt = careful(t('timetable.remove'), t('timetable.sure'), () => remove(slot.id));
  const buttons = [
    el('button', { className: 'plain main', textContent: t(clash ? 'timetable.save_new' : 'timetable.save') }),
    button(t(clash ? 'timetable.give_up' : 'timetable.cancel'), cancel),
    slot.id && !clash ? removeIt : null,
  ];
  const form = el(
    'form',
    { className: 'entry' },
    field('timetable.from', time),
    dayButtons(slot),
    field('timetable.play', play),
    turns,
    bright,
    clash ? el('p', { className: 'note', role: 'status' }, clash) : null,
    el('div', { className: 'row' }, ...buttons),
  );
  form.onsubmit = event => {
    event.preventDefault();
    save();
  };
  return form;
}
