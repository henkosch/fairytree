/* What the tree shows: { id, params, since, fade_s }, and id null for lights
 * off. The page, the program and the players all go by this one. It is kept in
 * show.json, so a restart goes on where the tree was.
 *
 * Whoever has to know of a change says so with onChange(): that is how it gets
 * to the players (tree.js).
 *
 * If nothing may flash, everything that is to be on has to be known not to. A show
 * that is not is held back here, on its way to the players and to the page, whoever
 * put it on: lights that are switched on again, the timetable, the end of a scan, a
 * restart. What is seen meanwhile, and what comes of it, is effects/engine/catalogue/held-back.js.
 *
 * For a moment something else may lie over it (moment.js). It is seen like a show, but it is not what is on, and it
 * is never kept.
 */
import { now } from '../shared/node/clock.js';
import { FIRST } from '../effects/engine/catalogue/catalogue.js';
import { seenOf } from '../effects/engine/catalogue/held-back.js';
import { renamed } from '../effects/engine/former-names.js';
import { openUntilKept } from './until-kept.js';

export { FIRST };
const SAVE_AFTER_MS = 1000, FADE_S = 1;
/** If nothing may flash, no change is faster than this, of the show or of its settings: a harmless dark picture
 * and a harmless bright one can make a flash together. */
const BLEND_S = 1.5;
const TOGETHER_S = 0.02;         // two starts this close are the same: after a restart they are a little apart

/** `find` tells what an id stands for, or null (effects/engine/catalogue/catalogue.js); `codeOf`
 * gives the text of an effect somebody wrote, which the players need; `mayPlay(show, params)`
 * says whether a show of the catalogue may be seen with these changes to its settings, and `mayFlash()` whether
 * anything may flash. */
export function openShow(store, find, others = {}) {
  const { codeOf = () => undefined, mayPlay = () => true, mayFlash = () => true, wall = Date.now } = others;
  const isKnown = shown => !!shown && (shown.id === null || !!find(shown.id));
  /** Kept by an older version, perhaps with settings that have other names now. */
  function inPresentNames(shown) {
    const defaults = shown?.params && find(shown.id)?.effect?.defaults;
    return defaults ? { ...shown, params: renamed(shown.params, defaults) } : shown;
  }

  const kept = store.read('show');
  const first = isKnown(kept) ? kept : { id: FIRST, since: new Date(wall()).toISOString() };
  let { id, params } = inPresentNames({ id: first.id, params: first.params ?? {} });
  let { since } = first;
  const keptAt = kept?.saved ?? (Date.parse(kept?.since) || 0);
  let last = inPresentNames(first.last ?? null);     // what was on before the lights went off: { id, params }
  let fade_s = FADE_S;
  let cover = null;                      // what lies over it for a moment: { id, params, start, since }
  let coverFade_s = null;                // how long that takes to come, or to go. Null: the show has changed since then
  // The computer's clock is used only here, once. From then on all players count
  // from this moment on the clock that never jumps.
  let start = now() - Math.max(0, (wall() - Date.parse(since)) / 1000 || 0);
  const listeners = [];

  const toKeep = () => ({ id, params, since, last, saved: wall() });
  const untilKept = openUntilKept(() => store.write('show', toKeep()));
  let isTuned = null;                    // the timer that saves the settings somebody is just changing
  function save() {
    clearTimeout(isTuned);
    isTuned = null;
    untilKept.tryIt();
  }
  function tell() {
    for (const hear of listeners) hear();
  }
  /** What the id stands for now, null for lights off. */
  const found = () => (id === null ? null : find(id));
  /** The show, { id, params }, or as long as it is held back something in its place. */
  const allowed = () => seenOf({ id, params }, { find, mayPlay });
  /** What is really seen. */
  const seen = () => cover ?? allowed();

  /** Whether every change has to be soft. A pattern that measures the tree has to do at once what it is told. */
  const isGentle = () => !mayFlash() && !found()?.measuring;
  /** How long it takes to come on. No fade at all is only asked for at the start of the program. */
  function softly() {
    const wanted_s = coverFade_s ?? fade_s;
    return isGentle() && wanted_s ? Math.max(wanted_s, BLEND_S) : wanted_s;
  }

  function tune(changes) {
    params = changes;
    // Tuning sends many of these a second: too many for a memory card.
    isTuned ??= setTimeout(save, SAVE_AFTER_MS);
  }
  function putOn(next, changes, over_s, from) {
    // After a scan in the dark "on" should not bring its pattern.
    if (next === null && !found()?.measuring) last = { id, params };
    const ago_ms = from === undefined ? 0 : 1000 * (now() - from);
    id = next;
    params = changes;
    since = new Date(wall() - ago_ms).toISOString();
    fade_s = over_s;
    if (!cover) coverFade_s = null;
    start = from ?? now();
    save();
  }

  return {
    /** What somebody or something put on. */
    get: () => ({ id, params, since, fade_s }),
    /** The same as it is seen, for the page. */
    asSeen() {
      const { id: itsId, params: tuned } = seen();
      return { id: itsId, params: tuned, since: cover?.since ?? since, fade_s: softly() };
    },
    /** When show.json was written that the program began with, in ms; 0 if there was none. */
    keptAt: () => keptAt,
    /** Whether what is on could not be saved. */
    isUnsaved: untilKept.isMissing,
    /** What show.json is to hold now. */
    toKeep,
    isHeldBack: () => allowed().params !== params,
    /** For how long what is seen has been on, by the clock that never jumps. */
    seconds: () => Math.max(0, now() - (cover?.start ?? start)),
    /** For the players: an effect with all changes to its settings, and the show's start on their clock. What lies over
     * the show for a moment says what it `covers`: that counts if the players have to let the lights go. Unless it
     * `mayFlash`, the player looks out for that while it plays. */
    forPlayers() {
      const { id: itsId, params: tuned } = seen(), show = itsId === null ? null : find(itsId);
      const effect = show && show.effect.id, code = show ? codeOf(effect) : undefined;
      const blend_s = isGentle() ? BLEND_S : 0;
      const itsStart = cover?.start ?? start;
      return {
        id: itsId, effect, params: { ...show?.params, ...tuned }, start: itsStart, fade_s: softly(), blend_s, code,
        mayFlash: !isGentle(),
        ...(cover && { covers: { id } }),
      };
    },
    /** When it started, on the clock that never jumps. */
    start: () => start,
    /** Puts a show on, null for lights off, in `over_s` seconds. The same id again only changes its
     * parameters, where it is now. `from` is the start of another tree's show, to play in step with that one. */
    set(next, changes = {}, over_s = FADE_S, from = undefined) {
      const isElsewhere = from !== undefined && Math.abs(from - start) > TOGETHER_S;
      if (next === id && !isElsewhere) tune(changes);
      else putOn(next, changes, over_s, from);
      tell();
    },
    /** Lays something over it, { id, params, start }, or takes that away again with null. */
    cover(next) {
      if (next?.id === cover?.id && next?.params === cover?.params && next?.start === cover?.start) return;
      cover = next && { ...next, since: new Date(wall() - 1000 * (now() - next.start)).toISOString() };
      coverFade_s = FADE_S;
      tell();
    },
    /** The effect that plays is another one now, or something else may be seen: the players need to know. */
    renewed: tell,
    /** The picture goes on under another name, as when it is saved as a profile. */
    rename(next, changes = {}) {
      id = next;
      params = changes;
      save();
      tell();
    },
    /** All settings of what plays, as { effect, settings }, null for lights off. */
    playing() {
      const show = found();
      return show && { effect: show.effect.id, settings: { ...show.effect.defaults, ...show.params, ...params } };
    },
    /** What was on before the lights went off. */
    last: () => (last && find(last.id) ? last : { id: FIRST, params: {} }),
    /** `hear()` is called after every change. */
    onChange(hear) {
      listeners.push(hear);
    },
    /** Keeps at once what waits to be kept. */
    saveNow() {
      if (isTuned || untilKept.isMissing()) save();
    },
    close() {
      if (isTuned) save();
      untilKept.close();
    },
  };
}
