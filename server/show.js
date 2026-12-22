/* What the tree shows: { id, params, since }, and id null for lights off. The
 * page, the rotation and the players all go by this one. It is kept in
 * show.json, so a restart goes on where the tree was.
 */
import { now } from '../player/clock.js';
import { log } from './log.js';

/** On a tree that was never told what to play. */
const FIRST = 'candles';
const SAVE_AFTER_MS = 1000;

/** `find` tells what an id stands for, or null (web/app/catalogue.js). */
export function openShow(store, find) {
  const kept = store.read('show'), known = id => !!find(id);
  let show = kept && (kept.id === null || known(kept.id)) ? { params: {}, ...kept } : { id: FIRST, params: {}, since: new Date().toISOString() };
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
    /** For the players: an effect with all changes to its settings, and the show's start on their clock. */
    forPlayers() {
      const of = show.id === null ? null : find(show.id);
      return { id: show.id, effect: of && of.effect.id, params: { ...of?.params, ...show.params }, start };
    },
    /** The picture goes on under another name, as when it is saved. */
    rename(id, params = {}) { show = { ...show, id, params }; save(); for (const tell of listeners) tell(); },
    /** The same id again only changes its parameters, where it is now. */
    set(id, params = {}) {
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
