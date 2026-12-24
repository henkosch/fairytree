/* The timetable: what the tree shows, and from when. Each entry lasts until the
 * next one, so there are no ends to set and no gaps.
 */
import { button, el, toggle } from '../../ui/dom.js';
import { rebuild } from '../../ui/rebuild.js';
import { slotForm } from './form.js';
import { beginning, slotLine, slotRow, unfinishedRow } from './list.js';
import { EVERY_DAY } from './words.js';

export const title = 'timetable.title';
export const oneTree = true;

const NEW = { days: EVERY_DAY, start: '18:00', play: { group: 'favourites' }, every_min: 3, brightness: 100 };
/** An entry that somebody left without saving it, for going on: tree -> { entry, was }. */
const unfinished = {};
/** What was there when this was last closed, for opening it again as it was: tree -> { edited, was, aside }. */
const asLeft = {};
const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function open(box, { connection, page, t, inside }) {
  const tree = page.state()?.tree ?? '1';
  let edited = null; // the entry in the form: a copy
  let was = null; // how it was when it was opened. The server compares: somebody else may be faster
  let clash = null; // why it cannot be saved as it is: somebody else was
  let known = ''; // what the list was drawn of
  let isOpen = true;
  const trouble = el('p', { className: 'note', role: 'status' });
  const table = () => page.state()?.timetable;
  const groups = () => page.state()?.groups || [];

  // ------------------------------------------------------- the entry in the form
  function edit(slot) {
    edited = structuredClone(slot);
    was = slot;
    clash = null;
    trouble.textContent = '';
    draw();
  }
  /** Goes on with the one that was left. */
  function goOn() {
    ({ entry: edited, was } = unfinished[tree]);
    unfinished[tree] = null;
    clash = null;
  }
  /** Out of the form: what was changed is not lost. */
  function putAside() {
    if (edited && !isSame(edited, was)) unfinished[tree] = { entry: edited, was };
    edited = null;
  }
  /** It was saved, removed or given up. */
  function done() {
    if (!edited) return draw();
    edited = null;
    page.going.up();
  }
  async function send(changes) {
    trouble.textContent = '';
    try {
      await connection.timetable(changes);
    } catch (e) {
      if (e.status === 409) somebodyWasFaster(e.answer.now, changes);
      else trouble.textContent = t('ui.not_saved');
      return;
    }
    done();
  }
  /** Only this entry: somebody else may be changing another one. The first one switches the timetable on. */
  function save(entry) {
    const { id, ...asNewOne } = entry;
    const slot = clash ? asNewOne : entry;
    const isFirst = !table().slots.length && !slot.id;
    return send({ slot, ...(slot.id && { was }), ...(isFirst && { on: true }) });
  }
  /** Meanwhile somebody else has changed the entry, so it is another one `now`, or removed it: null. */
  function somebodyWasFaster(now, { remove }) {
    if (!isOpen) return; // what was typed is waiting in the list
    const line = now && slotLine(now, groups());
    if (remove) {
      // They have to see what it is now that they want to delete.
      edit(now);
      trouble.textContent = t('timetable.look_again', { now: line });
      return;
    }
    // What they typed stays, and they say what becomes of it.
    clash = now ? t('timetable.changed', { now: line }) : t('timetable.gone');
    draw();
    box.querySelector('form button.main')?.focus();
  }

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
      clash,
      save: () => save(slot),
      cancel: done,
      remove: id => send({ remove: id, was }),
    });
    box.replaceChildren(form, trouble);
  }
  function drawList({ on, slots, now, no_time: hasNoTime }) {
    const add = button(t('timetable.add'), () => edit({ ...NEW }));
    const goOnAndDraw = () => {
      goOn();
      draw();
    };
    const left = unfinished[tree]?.entry;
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
        onclick: () => edit(slot),
      });
    rebuild(box, () => [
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
      ({ edited, was } = form);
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
    isOpen = false;
    asLeft[tree] = { edited, was, aside: unfinished[tree] };
    putAside();
    unlisten();
  };
}
