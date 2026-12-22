/* Who decides what is on: somebody by hand, the timetable, or the favourites
 * taking turns.
 *
 * Without a timetable the group chosen on the page takes turns if somebody
 * switched that on. With one, each slot says what is on, until somebody chooses
 * by hand: that stays until the next slot starts, or until they go back to the
 * timetable.
 */
import { now } from '../common/clock.js';
import { nextOf } from '../web/shared/book.js';
import { same } from '../web/shared/settings.js';
import { log } from '../common/log.js';
import { FIRST } from './show.js';
import { cleanSlots, slotAt } from './timetable.js';

const TURN_S = 150;                  // how long a favourite is on; each time up to a fifth more or less
const SOFT_S = 15, FADE_S = 1;       // from one show to the next: for night lights and by the timetable, or in the evening
const DIM = 40;                      // up to this brightness it is a quiet hour
/** A clock that is set back a little must not bring the slot before back for a moment. */
const CORRECTION_MS = 10 * 60e3;
const TOLD_S = 120;                   // so long the page says that a show was taken off
const MEASURING_MS = 3600e3;         // a measuring pattern is left alone, but not for ever
/** A Raspberry Pi has no clock of its own: until the network tells it the time it
 * goes on from when it was switched off, or from 1970. */
const EARLIEST = Date.UTC(2026, 11, 1), PATIENCE_S = 30 * 60;
/** Whoever switches the lights on then must not be dazzled. What was dark at night
 * counts as night for a while longer: somebody may still be asleep. */
const NIGHT = { from: 22, to: 6, longest: 8, brightness: 30 };

/** `find` and `isMeasuring` are the catalogue's; `wall` and `clock` are the two clocks, so tests can bring their own. */
export function openProgram({ store, show, book, lights, find, isMeasuring = () => false, wall = Date.now, clock = now }) {
  const kept = store.read('timetable');
  let on = kept.on !== false, slots = cleanSlots(kept.slots) || [];
  let begun = kept.begun || null;    // the slot that was put on last: { at, slot }
  let hand = kept.hand || null;      // who chose since then: null the slot, 'show' somebody, 'turns' somebody chose a group
  let before = kept.before || null;  // the same from before the lights were switched off by hand
  let seen = kept.seen || 0;         // the latest time that was right
  let bright = !!kept.bright;        // whether somebody set the brightness since then
  let missing = !!kept.missing;      // what the slot asks for was not measured yet: it comes as soon as it is
  let stopped = null;                // the show that was taken off because it flashes, until somebody chooses
  /** Whether to believe the clock. After a start not while it is behind what we
   * saw before; but not for ever, because that may have been the wrong one. */
  const opened = clock();
  let sure = false;
  function trusted() {
    sure ||= wall() >= Math.max(seen, begun?.at || 0) || clock() - opened > PATIENCE_S;
    return sure && wall() >= EARLIEST;
  }
  function save() {
    if (trusted()) seen = wall();
    // A full disk must not stop the tree.
    try { store.write('timetable', { on, slots, begun, hand, before, seen, missing, bright }); } catch (e) { log('timetable.json not saved:', e.message); }
  }
  /** The slot of this moment, null if there is none or nobody knows the time. */
  const current = () => (on && trusted() ? slotAt(slots, wall()) : null);
  function byHand(what) { if (begun && hand !== what) { hand = what; save(); } }

  const playable = id => { const s = find(id); return !!s && !isMeasuring(id) && (lights.flashing() || (!s.flashes && s.measured)); };
  /** Whether something the slot asks for may turn out to be playable. */
  const unproved = play => !lights.flashing() && [play.show, ...(book.group(play.group)?.shows || [])].some(id => id && find(id)?.measured === false);
  const poolOf = group => (book.group(group)?.shows || []).filter(playable);

  // ------------------------------------------------------------ taking turns
  /** The group that takes turns now: { group, every_s }, or null. */
  function turns() {
    if (begun && !hand) { const { play, every_min } = begun.slot; return play?.group && every_min ? { group: play.group, every_s: 60 * every_min } : null; }
    const { on: rotating, group } = book.rotation();
    return rotating && (!begun || hand === 'turns') ? { group, every_s: TURN_S } : null;
  }
  let nextSwitch = 0;
  /** What is on the tree gets a full turn from now. */
  const later = () => { nextSwitch = clock() + (turns()?.every_s ?? TURN_S) * (0.8 + 0.4 * Math.random()); };
  const recent = [];
  function note() { const { id } = show.get(); if (id && id !== recent.at(-1)) { recent.push(id); recent.splice(0, recent.length - 10); } }
  note(); show.onChange(note);

  const isNight = id => !!id && find(id)?.effect.mood === 'night';
  const fadeTo = id => (lights.brightness() <= DIM || isNight(id) || isNight(show.get().id) ? SOFT_S : FADE_S);
  /** Another one of the group. An empty group changes nothing. */
  function turn(group, fade_s) {
    const id = nextOf(poolOf(group), recent);
    if (id && id !== show.get().id) { show.set(id, {}, fade_s ?? fadeTo(id)); log('rotation', id); }
    later();
  }
  /** Never dark by accident: something is on, if need be what was on before. */
  function stay(fade_s, from) {
    if (show.get().id !== null) return;
    const { id, params } = show.last();
    show.set(playable(id) ? id : FIRST, playable(id) ? params : {}, fade_s, from);
  }

  // ------------------------------------------------------------ the timetable
  const sameSlot = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function isNew({ slot, at }) {
    if (!begun) return true;
    if (at < begun.at && begun.at - wall() < CORRECTION_MS && slots.some(s => sameSlot(s, begun.slot))) return false;
    return at !== begun.at || !sameSlot(slot, begun.slot);
  }
  function begin({ slot, at }, fade_s = SOFT_S) {
    const { play, brightness } = slot;
    begun = { at, slot }; hand = null; bright = false; missing = !!play && !(play.show ? playable(play.show) : poolOf(play.group).length) && unproved(play);
    save();
    log('timetable', slot.start, play === null ? 'lights off' : `${play.group || play.show} ${brightness}%`);
    // Lights off says nothing about the brightness: whoever switches them on at night wants what was before.
    if (play) lights.setBrightness(brightness, fade_s);
    if (play === null) { if (show.get().id !== null) show.set(null, {}, fade_s); }
    else if (play.show) { if (!playable(play.show)) stay(fade_s); else if (show.get().id !== play.show) show.set(play.show, {}, fade_s); }
    else if (!poolOf(play.group).length) stay(fade_s);
    else if (!poolOf(play.group).includes(show.get().id)) turn(play.group, fade_s);
    later();
  }

  /** What is on cannot stay: another one takes its place. */
  function another() {
    const taking = turns(), { id } = show.get();
    if (taking) turn(taking.group);
    if (show.get().id === id) show.set(FIRST);
    return id;
  }
  /** Something that flashes is on and must not be. */
  function replace() {
    const id = another();
    stopped = { id, at: clock() };
    log('flashes, taken off:', id);
  }
  /** What the slot asks for has been measured in the meantime. */
  function lookAgain() {
    const { play } = begun.slot;
    if (play.show ? playable(play.show) : poolOf(play.group).length) begin(begun);
    else if (!unproved(play)) { missing = false; save(); }
  }

  function tick(fade_s = SOFT_S) {
    const { id, since } = show.get(), playing = id === null ? null : find(id);
    // A profile may turn out to flash only when it has been measured. Until then nobody knows.
    if (playing?.flashes && playing.measured && !isMeasuring(id) && !lights.flashing()) return replace();
    if (isMeasuring(id) && Math.abs(wall() - Date.parse(since)) < MEASURING_MS) return;
    const slot = current();
    if (slot && isNew(slot)) return begin(slot, fade_s);
    if (missing && begun && !hand) return lookAgain();
    // The clock was ahead and has been set right. If that were not noted, nobody would believe it after a restart.
    if (trusted() && seen - wall() > 60e3) save();
    // Lights off means off: the rotation waits for somebody to switch them on.
    const taking = turns();
    if (taking && id !== null && clock() >= nextSwitch) turn(taking.group);
  }
  if (!slots.length || !on) { begun = null; hand = null; missing = false; }
  later();                           // after a restart the tree keeps its turn
  tick(0);                           // what is due now is on from the first moment: no evening show at night
  const timer = setInterval(() => tick(), 2000);

  /** For a slot with lights off: is it night, or has it been dark since the night? */
  function isNightNow() {
    const hour = new Date(wall()).getHours();
    if (hour >= NIGHT.from || hour < NIGHT.to) return true;
    // Several slots in a row may have the lights off.
    let since = begun.at;
    for (let s; begun.at - since < 12 * 3600e3 && (s = slotAt(slots, since - 1)) && !s.slot.play;) since = s.at;
    return hour < NIGHT.longest && since < new Date(wall()).setHours(NIGHT.to, 0, 0, 0);
  }
  /** At night, when the timetable has the lights off, the brightness may still be
   * that of the evening. Whoever switches them on gets the dim one of the night. */
  function gently() {
    if (!begun || begun.slot.play || bright || !trusted() || !isNightNow() || lights.brightness() <= DIM) return;
    const dim = slots.filter(s => s.play && s.brightness <= DIM).map(s => s.brightness);
    lights.setBrightness(dim.length ? Math.max(...dim) : NIGHT.brightness, 0);
  }

  const day = ms => new Date(ms).getDay() || 7;
  return {
    tick,
    state() {
      const taking = turns(), slot = current(), other = !!taking && poolOf(taking.group).some(id => id !== show.get().id);
      // Another slot may come before the next turn.
      const left = Math.min(nextSwitch - clock(), slot?.next ? (slot.next.at - wall()) / 1000 : Infinity);
      return {
        rotate: !!taking, group: taking?.group ?? book.rotation().group,
        next_s: other ? Math.max(0, Math.round(left)) : null,
        by_timetable: !!taking && !!begun && !hand,
        // Once flashing is allowed again there is nothing to tell.
        stopped: stopped && !lights.flashing() && clock() - stopped.at < TOLD_S ? stopped.id : null,
        timetable: {
          on, slots, no_time: on && slots.length > 0 && !trusted(),
          now: begun && slot ? begun.slot.id : null,
          by_hand: !!begun && !!slot && (!!hand || (!!begun.slot.play && lights.brightness() !== begun.slot.brightness)),
          next: slot?.next ? { id: slot.next.slot.id, start: slot.next.slot.start, day: day(slot.next.at), in_s: Math.round((slot.next.at - wall()) / 1000) } : null,
        },
      };
    },

    // ---------------------------------------------------------- by hand
    /** Somebody chose a show, or tuned the one that is on. It gets its full turn.
     * `from`: in step with other trees, which began with it then. `goOn`: only one
     * step back in what was on, so a group that takes turns goes on after it. */
    pick(id, params, { from, goOn = false } = {}) {
      if (id === null) return this.switchOff();
      stopped = null;
      if (show.get().id === null) gently();
      const { id: now, params: old } = show.get(), tuning = id === now && !same(params, old), staying = goOn && !!turns();
      show.set(id, params, FADE_S, from);
      if (from !== undefined) {
        // In step means that none goes on to its next favourite by itself.
        const { on: rotating, group } = book.rotation();
        if (rotating && (!begun || hand === 'turns')) book.setRotation(false, group);
        byHand('show');
      } else if (!tuning && !staying && hand !== 'turns') byHand('show');
      later();
    },
    /** What somebody sets on purpose stays, also over off and on. */
    setBrightness(percent) {
      lights.setBrightness(percent);
      if (begun && !bright) { bright = true; save(); }
    },
    switchOff() {
      if (show.get().id === null) return;
      stopped = null; before = hand; show.set(null);
      byHand('show');
    },
    /** What was on comes back, and whoever decided about it decides again. */
    switchOn({ from } = {}) {
      if (show.get().id !== null) return;
      gently(); stay(FADE_S, from);
      // If the timetable had switched them off, this is somebody's own choice.
      if (begun) { hand = hand ? before : 'show'; save(); }
      later();
    },
    setRotation(rotating, group) {
      stopped = null;
      book.setRotation(rotating, group);
      byHand(rotating ? 'turns' : 'show');
      if (!rotating) return;
      // Starting on something that is not in the group: switch right away.
      if (poolOf(group).includes(show.get().id)) later(); else if (show.get().id !== null) turn(group, FADE_S);
    },
    /** The next one of the group that takes turns, now and not when its time comes. False if none does. */
    next() {
      const taking = turns();
      if (!taking) return false;
      stopped = null;
      turn(taking.group, FADE_S);
      return true;
    },
    another, replace, gently,

    // ---------------------------------------------------------- the timetable
    /** All slots, or one to be added or changed (`slot`) or removed (its id), so
     * two people do not undo each other's changes. False if they make no sense.
     * The slot of this moment starts at once if it is another one now. */
    setTimetable({ on: wanted = on, slots: list = slots, slot, remove }) {
      if (slot !== undefined || remove !== undefined) {
        list = slots.filter(s => s.id !== remove && s.id !== slot?.id);
        if (slot !== undefined) list.push(slot);
      }
      list = cleanSlots(list);
      if (!list) return false;
      on = !!wanted; slots = list;
      if (!on || !slots.length) { begun = null; hand = null; missing = false; }
      save();
      const due = current();
      if (due && isNew(due)) begin(due, FADE_S);
      return true;
    },
    /** Back to the timetable. */
    follow() { const slot = current() ?? begun; if (slot) begin(slot, FADE_S); },
    /** Whether there is one, switched on or not. */
    hasTimetable: () => slots.length > 0,
    close() { clearInterval(timer); },
  };
}
