/* What the tree shows: { id, params, since }, and id null for lights off. The
 * page, the rotation and the players all go by this one. It is kept in
 * show.json, so a restart goes on where the tree was.
 */
import { now } from '../player/clock.js';
import { log } from './log.js';

/** On a tree that was never told what to play. */
const FIRST = 'candles';
const SAVE_AFTER_MS = 1000;

/** `known` says whether an id can be played, `fitting(id, params)` leaves of the
 * parameters what the show can use. */
export function openShow(store, known, fitting = (id, params) => params) {
  const kept = store.read('show');
  let show = kept && (kept.id === null || known(kept.id)) ? { ...kept, params: fitting(kept.id, kept.params || {}) } : { id: FIRST, params: {}, since: new Date().toISOString() };
  // The computer's clock is used only here, once. From then on all players count
  // from this moment on the clock that never jumps.
  let start = now() - Math.max(0, (Date.now() - Date.parse(show.since)) / 1000 || 0);
  const listeners = [];

  let unsaved = null;
  function save() {
    clearTimeout(unsaved); unsaved = null;
    // A full disk must not stop the tree.
    try { store.write('show', show); } catch (e) { log('show.json not saved:', e.message); }
  }

  return {
    get: () => show,
    /** For how long it has been on, by the clock that never jumps. */
    seconds: () => Math.max(0, now() - start),
    /** For the players: the same, with its start on their clock. */
    forPlayers: () => ({ id: show.id, params: show.params, start }),
    /** The same id again only changes its parameters, where it is now. */
    set(id, wanted = {}) {
      const params = fitting(id, wanted);
      if (id === show.id) {
        show = { ...show, params };
        // Tuning sends many of these a second: too many for a memory card.
        unsaved ??= setTimeout(save, SAVE_AFTER_MS);
      } else {
        show = { id, params, since: new Date().toISOString() };
        start = now();
        save();
      }
      for (const tell of listeners) tell();
    },
    onChange(tell) { listeners.push(tell); },
    close() { if (unsaved) save(); },
  };
}
