/* The timetable: what the tree shows, and from when. Each entry lasts until the
 * next one, so there are no ends to set and no gaps.
 */
import { button, el, toggle } from '../../ui/dom.js';
import { refill } from '../../ui/refill.js';
import { slotForm } from './form.js';
import { beginning, slotRow, unfinishedRow } from './list.js';
import { EVERY_DAY } from './words.js';

export const title = 'timetable.title';
export const oneTree = true;

const NEW = { days: EVERY_DAY, start: '18:00', play: { group: 'favourites' }, every_min: 3, brightness: 100 };
/** An entry that somebody left without saving it, for going on: tree -> entry. */
const unfinished = {};
/** What was there when this was last closed, for opening it again as it was: tree -> { edited, before, aside }. */
const asLeft = {};

export function open(box, { connection, page, t, inside }) {
  const tree = page.state()?.tree ?? '1';
  let edited = null; // the entry in the form: a copy
  let before = ''; // how it was
  let known = ''; // what the list was drawn of
  const trouble = el('p', { className: 'note', role: 'status' });
  const table = () => page.state()?.timetable;
  const groups = () => page.state()?.groups || [];

  // ------------------------------------------------------- the entry in the form
  function edit(slot) {
    edited = slot;
    before = JSON.stringify(slot);
    draw();
  }
  /** Goes on with the one that was left. It counts as changed, whatever is done to it now. */
  function goOn() {
    edited = unfinished[tree];
    unfinished[tree] = null;
    before = '';
  }
  /** Out of the form: what was changed is not lost. */
  function putAside() {
    if (edited && JSON.stringify(edited) !== before) unfinished[tree] = edited;
    edited = null;
  }
  /** It was saved, removed or given up. */
  function done() {
    if (!edited) return draw();
    edited = null;
    page.going.up();
  }
  async function send(changes) {
    try {
      await connection.timetable(changes);
    } catch (e) {
      trouble.textContent = t('ui.not_saved');
      return;
    }
    trouble.textContent = '';
    done();
  }
  /** Only this entry: somebody else may be changing another one. The first one switches the timetable on. */
  const save = slot => send(table().slots.length ? { slot } : { slot, on: true });

  // ------------------------------------------------------------------ drawing it
  function drawForm() {
    const leave = () => {
      putAside();
      draw();
    };
    page.going.inside(leave, t('timetable.title'), t(edited.id ? 'timetable.entry' : 'timetable.add'));
    const slot = edited;
    const form = slotForm(slot, {
      groups: groups(),
      mayFlash: page.state().flashing !== false,
      save: () => save(slot),
      cancel: done,
      remove: id => send({ remove: id }),
    });
    box.replaceChildren(form, trouble);
  }
  function drawList({ on, slots, now, no_time: hasNoTime }) {
    const add = button(t('timetable.add'), () => edit({ ...NEW }));
    const goOnAndDraw = () => {
      goOn();
      // It may have been removed meanwhile: then it is a new one.
      if (!slots.some(slot => slot.id === edited.id)) edited = { ...edited, id: undefined };
      draw();
    };
    const left = unfinished[tree];
    const aside = left ? unfinishedRow(left, { groups: groups(), onclick: goOnAndDraw }) : null;
    if (!slots.length) {
      const begin = changes => send({ on: true, ...changes });
      const children = beginning({ state: { ...page.state(), tree }, add, aside, begin });
      return box.replaceChildren(...children.filter(Boolean), trouble);
    }
    const rowOf = slot =>
      slotRow(slot, {
        groups: groups(),
        isNow: on && slot.id === now,
        onclick: () => edit(structuredClone(slot)),
      });
    refill(box, () => [
      toggle(t('timetable.on'), on, wanted => send({ on: wanted })),
      hasNoTime ? el('p', { className: 'note' }, t('lights.no_time')) : null,
      el('div', { className: on ? 'rows' : 'rows asleep' }, ...slots.map(rowOf)),
      aside,
      add,
      trouble,
    ]);
  }
  function draw() {
    if (!table()) return;
    if (edited) drawForm();
    else drawList(table());
  }

  /** The form is to be open: as it was (another language), or with what was left (a step forward). */
  function openForm() {
    const { aside, ...form } = asLeft[tree] ?? {};
    delete asLeft[tree];
    if (form.edited) {
      ({ edited, before } = form);
      unfinished[tree] = aside;
    } else if (unfinished[tree]) goOn();
  }

  if (inside) openForm();
  draw();
  const unlisten = page.listen(() => {
    const { on, no_time: hasNoTime, slots, now } = table() ?? {};
    const latest = JSON.stringify([on, hasNoTime, slots, now, groups()]);
    if (latest !== known && !edited) draw();
    known = latest;
  });
  return () => {
    asLeft[tree] = { edited, before, aside: unfinished[tree] };
    putAside();
    unlisten();
  };
}
