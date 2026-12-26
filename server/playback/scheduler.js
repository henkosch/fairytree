/* Who decides what is on: somebody by hand, the timetable, or a group whose shows
 * take turns.
 *
 * Without a timetable the group chosen on the page takes turns if somebody
 * switched that on. With one, each slot says what is on, until somebody chooses
 * by hand: that stays until the next slot starts, or until they go back to the
 * timetable.
 */
import { now } from '../../shared/node/clock.js';
import { same } from '../../effects/engine/catalogue/settings.js';
import { given } from '../../shared/given.js';
import { log } from '../../shared/node/log.js';
import { DIM, isNight, nightBrightness } from './night-dimming.js';
import { openFlashFilter } from './flash-filter.js';
import { FIRST } from './current-show.js';
import { tryToKeep } from '../storage/store.js';
import { cleanSlots, isSameSlot, slotAt } from './timetable.js';
import { openTrustedClock } from './trusted-clock.js';
import { openRotation } from './rotation.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

const TURN_S = 150;                  // how long a show of a group is on, if the timetable does not say it
/** From one show to the next: for night lights and by the timetable, or in the evening. */
const SOFT_S = 15, FADE_S = 1;
/** A clock that is set back a little must not bring the slot before back for a moment. */
const CORRECTION_MS = 10 * 60e3;
const TOLD_S = 120;                  // so long the page says that a show was taken off
const PATTERN_MS = 3600e3;           // a measuring pattern is left alone, but not for ever
const LOOK_MS = 2000;

/** When a slot starts, for the page: Monday is 1. */
const aboutStart = ({ slot: { id, start }, at }, moment) => (
  { id, start, day: new Date(at).getDay() || 7, in_s: Math.round((at - moment) / 1000) }
);
/** Who has decided since the slot of this moment began. These words are in timetable.json. */
const SLOT = null;                   // nobody: what the slot says is on
export const SOMEBODY = 'show';            // somebody chose a show, or lights off
const THEIR_GROUP = 'turns';         // somebody chose a group: its shows take turns
/** What is noted when the timetable decides nothing. */
const NO_SLOT = { begun: null, hand: SLOT, missing: false };

/** For a timetable.json that somebody else writes: in the slot of this `moment` what is on stays, as if somebody had
 * chosen it by hand, also after the lights were off. From the next one on the timetable decides. That nobody has set the
 * brightness (`bright`) stays so: that of the file may be from a bright afternoon, and at night the slot knows better. */
export function untouchedSlot({ on, slots }, moment) {
  const current = on ? slotAt(slots, moment) : null;
  return current && { begun: { at: current.at, slot: current.slot, since: moment }, hand: SOMEBODY, before: SOMEBODY };
}

/**
 * store               timetable.json is kept there
 * show, book, lights  what the tree shows (current-show.js), the groups (effects/engine/catalogue/book.js), its
 *                     brightness (brightness-flashing-frame-rate.js)
 * find, isMeasuring   the catalogue's
 * wall, clock         the two clocks, so tests can bring their own
 */
export function openScheduler({ store, show, book, lights, find, isMeasuring, wall = Date.now, clock = now }) {
  const kept = store.read('timetable');
  let isOn = kept.on !== false, slots = cleanSlots(kept.slots) || [];
  let begun = kept.begun || null;    // the slot that was put on last: { at, slot }, and `since`, when that was
  let hand = kept.hand || SLOT;      // who has decided since then: SLOT, SOMEBODY or THEIR_GROUP
  let before = kept.before || SLOT;  // the same from before the lights were switched off by hand
  let isBright = !!kept.bright;      // whether somebody set the brightness since then
  let isMissing = !!kept.missing;    // what the slot asks for was not checked yet: it comes as soon as it is
  let stopped = null;                // what was taken off because it flashes, until somebody chooses: { id, at }
  const time = openTrustedClock({ wall, clock, seen: kept.seen, notBefore: () => begun?.at || 0 });
  const flashFilter = openFlashFilter({ mayFlash: lights.flashing, find, isMeasuring, book });
  const { isPlayable, playableOf, isUnchecked, mustGo } = flashFilter;
  const rotation = openRotation({ show, book, isPlayable, clock });

  const noted = () => (
    { on: isOn, slots, begun, hand, before, seen: time.note(), missing: isMissing, bright: isBright }
  );
  /** What the program notes for itself. */
  const notes = openSaveWithRetry(() => store.write('timetable', noted())), save = notes.tryIt;
  /** What somebody sets: an error if it cannot be kept, and then it does not hold either. */
  function keep(changes) {
    store.write('timetable', { ...noted(), ...changes });
    notes.isKept();
  }
  /** Somebody else decides from now on, until the next slot. Without one there is nothing to be noted. */
  function decides(who) {
    if (!begun || hand === who) return;
    hand = who;
    save();
  }

  // --------------------------------------------------------------- taking turns
  /** The group that takes turns now: { group, every_s }, or null. */
  function takingTurns() {
    if (begun && hand === SLOT) {
      const { play, every_min } = begun.slot;
      return play?.group && every_min ? { group: play.group, every_s: 60 * every_min } : null;
    }
    const { on, group } = book.rotation();
    return on && (!begun || hand === THEIR_GROUP) ? { group, every_s: TURN_S } : null;
  }
  /** What is on the tree gets a full turn from now. */
  const beginTurn = () => rotation.begin(takingTurns()?.every_s ?? TURN_S);
  const isNightLight = id => !!id && find(id)?.effect.mood === 'night';
  function fadeTo(id) {
    const isSoft = lights.brightness() <= DIM || isNightLight(id) || isNightLight(show.get().id);
    return isSoft ? SOFT_S : FADE_S;
  }
  /** Another one of the group. An empty group changes nothing. */
  function turn(group, fade_s) {
    const id = rotation.next(group);
    if (id && id !== show.get().id) {
      show.set(id, {}, fade_s ?? fadeTo(id));
      log('rotation', id);
    }
    beginTurn();
  }
  /** Never dark by accident: something is on, if need be what was on before. */
  function stay(fade_s, from) {
    if (show.get().id !== null) return;
    const last = show.last(), { id, params } = isPlayable(last.id) ? last : { id: FIRST, params: {} };
    show.set(id, params, fade_s, from);
  }

  // -------------------------------------------------------------- the timetable
  /** The slot of this moment, null if there is none or nobody knows the time. */
  const slotNow = () => (isOn && time.isTrusted() ? slotAt(slots, time.now()) : null);
  /** Whether a slot is another one than the one that was put on last. */
  function isNew({ slot, at }) {
    if (!begun) return true;
    const isCorrected = at < begun.at && begun.at - time.now() < CORRECTION_MS;
    if (isCorrected && slots.some(one => isSameSlot(one, begun.slot))) return false;
    return at !== begun.at || !isSameSlot(slot, begun.slot);
  }
  /** Puts a slot on: from now on it decides. */
  function begin({ slot, at }, fade_s = SOFT_S) {
    const { play, brightness, start } = slot;
    // Before the slot is noted: whoever finds the note after a power cut also finds its brightness.
    if (play) lights.setAtOnce(brightness, fade_s);
    begun = { at, slot, since: wall() };
    hand = SLOT;
    isBright = false;
    isMissing = !!play && !playableOf(play).length && isUnchecked(play);
    save();
    log('timetable', start, play ? `${play.group || play.show} ${brightness}%` : 'lights off');
    putOn(play, fade_s);
    beginTurn();
  }
  /** What a slot plays, null for lights off. If that is on already it stays as it is. */
  function putOn(play, fade_s) {
    const { id } = show.get(), choice = play ? playableOf(play) : [];
    if (!play) {
      // That says nothing about the brightness: whoever switches them on at night wants what was before.
      if (id !== null) show.set(null, {}, fade_s);
    } else if (!choice.length) stay(fade_s);
    else if (choice.includes(id)) return;
    else if (play.show) show.set(play.show, {}, fade_s);
    else turn(play.group, fade_s);
  }
  /** The one place that decides at the start of the program what holds in the middle of a slot. The slot is in
   * timetable.json and what is on in show.json, and either may not have got to the disk: it was full, another program
   * held the file, or the power went in between. */
  function holdAgain() {
    if (!begun) return;
    const { play, brightness } = begun.slot;
    if (play && !isBright) lights.setAtOnce(brightness, 0);
    // What somebody chose since then is on, as far as it was kept.
    if (hand !== SLOT || isMeasuring(show.get().id)) return;
    // An older show.json does not know of this slot. (Files from before these times were noted have only the other
    // two.)
    if (show.keptAt() < (begun.since ?? begun.at)) {
      putOn(play, 0);
      return;
    }
    // A newer one is right, whatever is on. If lights shine that the slot has off, or the other way round, somebody
    // switched them, and only that it was somebody is missing.
    const isDark = show.get().id === null, isDarkSlot = !play;
    if (isDark !== isDarkSlot) {
      before = SLOT;
      decides(SOMEBODY);
    }
  }
  /** Whether what the slot asks for has been checked in the meantime. */
  function lookForMissing() {
    const { play } = begun.slot;
    if (playableOf(play).length) begin(begun);
    else if (!isUnchecked(play)) {
      isMissing = false;
      save();
    }
  }
  function forgetSlot() {
    ({ begun, hand, missing: isMissing } = NO_SLOT);
  }

  // ------------------------------------------------------------- what goes away
  /** What is on cannot stay: another one takes its place. Returns the id of the one before. */
  function another() {
    const taking = takingTurns(), { id, params } = show.get();
    if (taking) turn(taking.group);
    if (show.get().id !== id) return id;
    // On a tree with very few LEDs even that one may flash. Rather dark than that.
    const isFirst = id === FIRST && !Object.keys(params).length;
    show.set(isFirst ? anythingElse() : FIRST);
    return id;
  }
  const anythingElse = () => book.groups().flatMap(({ shows }) => shows).find(isPlayable) ?? null;
  /** Something that flashes is on and must not be. */
  function replace() {
    const id = another();
    stopped = { id, at: clock() };
    log('flashes, taken off:', id);
  }
  // --------------------------------------------------------------- as time goes
  function tick(fade_s = SOFT_S) {
    const shown = show.get();
    if (mustGo(shown.id)) replace();
    else if (!isLeftAlone(shown)) followTime(fade_s);
  }
  const isLeftAlone = ({ id, since }) => isMeasuring(id) && Math.abs(time.now() - Date.parse(since)) < PATTERN_MS;
  function followTime(fade_s) {
    const slot = slotNow();
    if (slot && isNew(slot)) begin(slot, fade_s);
    else if (isMissing && begun && hand === SLOT) lookForMissing();
    else {
      // If that were not noted, nobody would believe the clock after a restart.
      if (time.wasAhead()) save();
      followTurns();
    }
  }
  function followTurns() {
    const taking = takingTurns();
    // Lights off means off: the group waits for somebody to switch them on.
    if (taking && show.get().id !== null && rotation.isOver()) turn(taking.group);
  }
  if (!slots.length || !isOn) forgetSlot();
  holdAgain();
  beginTurn();                       // after a restart the tree keeps its turn
  tick(0);                           // what is due now is on from the first moment: no evening show at night
  const timer = setInterval(() => tick(), LOOK_MS);

  // ------------------------------------------------------------------- by hand
  /** At night, when the timetable has the lights off, the brightness may still be
   * that of the evening. Whoever switches them on gets this one; null: there is no need. */
  function dimNow() {
    const isOffBySlot = !!begun && !begun.slot.play && !isBright;
    if (!isOffBySlot || lights.brightness() <= DIM) return null;
    return time.isTrusted() && isNight(slots, begun.at, time.now()) ? nightBrightness(slots) : null;
  }
  function gently() {
    const dim = dimNow();
    if (dim) lights.setAtOnce(dim, 0);
  }
  /** In step with other trees means that none goes on to its next show by itself. */
  function stopTurnsByHand() {
    const { on, group } = book.rotation();
    if (on && (!begun || hand === THEIR_GROUP)) tryToKeep(() => book.setRotation(false, group));
  }
  function switchOff() {
    if (show.get().id === null) return;
    stopped = null;
    before = hand;
    show.set(null);
    decides(SOMEBODY);
  }

  /** Who decided what is on: 'timetable', 'group' if it is one of a group that somebody has take turns, or 'hand'. */
  function decidedBy() {
    if (begun && hand === SLOT) return 'timetable';
    const taking = takingTurns();
    return taking && rotation.pool(taking.group).includes(show.get().id) ? 'group' : 'hand';
  }
  /** For the page. */
  function state() {
    const taking = takingTurns(), slot = slotNow();
    // Once flashing is allowed again there is nothing to tell.
    const isTold = stopped && !lights.flashing() && clock() - stopped.at < TOLD_S;
    return {
      rotate: !!taking,
      group: taking?.group ?? book.rotation().group,
      next_s: secondsLeft(taking, slot),
      by_timetable: !!taking && !!begun && hand === SLOT,
      by: decidedBy(),
      stopped: isTold ? stopped.id : null,
      timetable: {
        on: isOn, slots,
        no_time: isOn && slots.length > 0 && !time.isTrusted(),
        now: begun && slot ? begun.slot.id : null,
        by_hand: !!begun && !!slot && isOtherwise(),
        next: slot?.next ? aboutStart(slot.next, time.now()) : null,
      },
    };
  }
  /** Until another one comes, null if there is no other. */
  function secondsLeft(taking, slot) {
    const { id } = show.get(), hasOther = !!taking && rotation.pool(taking.group).some(other => other !== id);
    if (!hasOther) return null;
    // Another slot may come before the next turn.
    const untilSlot_s = slot?.next ? (slot.next.at - time.now()) / 1000 : Infinity;
    return Math.max(0, Math.round(Math.min(rotation.left_s(), untilSlot_s)));
  }
  /** Whether anything is not as the slot says. */
  const isOtherwise = () => hand !== SLOT || (!!begun.slot.play && lights.brightness() !== begun.slot.brightness);

  return {
    tick, state, another, replace, gently, dimNow, switchOff,
    /** While something covers the show its turn stands still: pauseTurns(what, isPaused). That is a moment (moment.js)
     * or a light show (light-shows/on-tree.js), or one over the other. */
    pauseTurns: rotation.pause,

    /** Somebody chose a show, or tuned the one that is on. It gets its full turn. Null is lights off.
     * `from`: in step with other trees, which began with it then. `goOn`: only one step back in what
     * was on, so a group that takes turns goes on after it. */
    pick(id, params, { from = null, goOn = false } = {}) {
      if (id === null) {
        switchOff();
        return;
      }
      const shown = show.get();
      const isTuning = id === shown.id && !same(params, shown.params), groupGoesOn = goOn && takingTurns() !== null;
      stopped = null;
      if (shown.id === null) gently();
      show.set(id, params, FADE_S, from);
      if (from !== null) {
        stopTurnsByHand();
        decides(SOMEBODY);
      } else if (!isTuning && !groupGoesOn && hand !== THEIR_GROUP) {
        // While a group takes turns that somebody chose, this is one of its turns.
        decides(SOMEBODY);
      }
      beginTurn();
    },
    /** What somebody sets on purpose stays, also over off and on. */
    setBrightness(percent) {
      const isFirst = !!begun && !isBright;
      // First that it is somebody's: after a restart the slot would put its own on again.
      if (isFirst) {
        try {
          keep({ bright: true });
        } catch (e) {
          // Darker it gets all the same (brightness-flashing-frame-rate.js).
          if (percent < lights.brightness()) lights.setBrightness(percent);
          throw e;
        }
      }
      try {
        lights.setBrightness(percent);
      } catch (e) {
        if (isFirst) save();
        throw e;
      }
      if (isFirst) isBright = true;
    },
    /** What was on comes back, and whoever decided about it decides again. */
    switchOn({ from } = {}) {
      if (show.get().id !== null) return;
      gently();
      stay(FADE_S, from);
      if (begun) {
        // If the timetable had switched them off, this is somebody's own choice.
        hand = hand === SLOT ? SOMEBODY : before;
        save();
      }
      beginTurn();
    },
    /** A group takes turns from now on, or not any more. `isKept()` is called when that is sure, before anything
     * is seen of it. Lights that are off wait for somebody to switch them on, unless `lightsOn` says that this does. */
    setRotation(on, group, isKept = () => {}, { lightsOn = false } = {}) {
      book.setRotation(on, group);
      isKept();
      stopped = null;
      decides(on ? THEIR_GROUP : SOMEBODY);
      if (!on) return;
      const { id } = show.get(), isDark = id === null;
      if (isDark && !lightsOn) return;
      if (isDark) gently();
      // Starting on something that is not in the group: another one right away.
      if (rotation.pool(group).includes(id)) beginTurn();
      else turn(group, FADE_S);
      // Of an empty group there is nothing to be seen, but light was asked for.
      stay(FADE_S);
    },
    /** The next one of the group that takes turns, now and not when its time comes. False if none does. */
    next() {
      const taking = takingTurns();
      if (!taking) return false;
      stopped = null;
      turn(taking.group, FADE_S);
      return true;
    },

    /** All slots, or one to be added or changed (`slot`) or removed (its id), so
     * two people do not undo each other's changes. False if they make no sense.
     * The slot of this moment starts at once if it is another one now. */
    setTimetable({ on = isOn, slots: list = slots, slot, remove = null }) {
      const added = Object.values(given({ slot })), isOne = added.length > 0 || remove !== null;
      const others = slots.filter(({ id }) => id !== remove && id !== slot?.id);
      const wanted = cleanSlots(isOne ? [...others, ...added] : list);
      if (!wanted) return false;
      const isNone = !on || !wanted.length;
      keep({ on: !!on, slots: wanted, ...(isNone && NO_SLOT) });
      isOn = !!on;
      slots = wanted;
      if (isNone) forgetSlot();
      const due = slotNow();
      if (due && isNew(due)) begin(due, FADE_S);
      return true;
    },
    /** Back to the timetable. */
    follow() {
      const slot = slotNow() ?? begun;
      if (slot) begin(slot, FADE_S);
    },
    /** Whether there is one, switched on or not. */
    hasTimetable: () => slots.length > 0,
    close() {
      clearInterval(timer);
      notes.close();
    },
  };
}
