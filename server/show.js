/* What the tree shows: { id, params, since, fade_s }, and id null for lights
 * off. The page, the program and the players all go by this one. It is kept in
 * show.json, so a restart goes on where the tree was.
 *
 * Whoever has to know of a change says so with onChange(): that is how it gets
 * to the players (tree.js).
 */
import { now } from '../common/clock.js';
import { FIRST } from '../web/shared/catalogue.js';
import { renamed } from '../web/effects/former-names.js';
import { tryWrite } from './store.js';

export { FIRST };
const SAVE_AFTER_MS = 1000, FADE_S = 1;
const TOGETHER_S = 0.02;         // two starts this close are the same: after a restart they are a little apart

/** `find` tells what an id stands for, or null (web/shared/catalogue.js); `codeOf`
 * gives the text of an effect somebody wrote, which the players need. */
export function openShow(store, find, { codeOf = () => undefined, wall = Date.now } = {}) {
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
  let last = inPresentNames(first.last ?? null);     // what was on before the lights went off: { id, params }
  let fade_s = FADE_S;
  // The computer's clock is used only here, once. From then on all players count
  // from this moment on the clock that never jumps.
  let start = now() - Math.max(0, (wall() - Date.parse(since)) / 1000 || 0);
  const listeners = [];

  let unsaved = null;
  function save() {
    clearTimeout(unsaved);
    unsaved = null;
    tryWrite(store, 'show', { id, params, since, last });
  }
  function tell() {
    for (const hear of listeners) hear();
  }
  /** What the id stands for now, null for lights off. */
  const found = () => (id === null ? null : find(id));

  function tune(changes) {
    params = changes;
    // Tuning sends many of these a second: too many for a memory card.
    unsaved ??= setTimeout(save, SAVE_AFTER_MS);
  }
  function putOn(next, changes, over_s, from) {
    // After a scan in the dark "on" should not bring its pattern.
    if (next === null && !found()?.measuring) last = { id, params };
    const ago_ms = from === undefined ? 0 : 1000 * (now() - from);
    id = next;
    params = changes;
    since = new Date(wall() - ago_ms).toISOString();
    fade_s = over_s;
    start = from ?? now();
    save();
  }

  return {
    get: () => ({ id, params, since, fade_s }),
    /** For how long it has been on, by the clock that never jumps. */
    seconds: () => Math.max(0, now() - start),
    /** For the players: an effect with all changes to its settings, and the show's start on their clock. */
    forPlayers() {
      const show = found(), effect = show && show.effect.id, code = show ? codeOf(effect) : undefined;
      return { id, effect, params: { ...show?.params, ...params }, start, fade_s, code };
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
    /** The effect that plays is another one now: the players need to know. */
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
    close() {
      if (unsaved) save();
    },
  };
}
