/* What the tree shows: { id, params, since, fade_s }, and id null for lights
 * off. The page, the program and the players all go by this one. It is kept in
 * show.json, so a restart goes on where the tree was.
 */
import { now } from '../common/clock.js';
import { FIRST } from '../web/shared/catalogue.js';
import { renamed } from '../web/effects/former-names.js';
import { log } from '../common/log.js';

export { FIRST };
const SAVE_AFTER_MS = 1000, FADE_S = 1;
const TOGETHER_S = 0.02;         // two starts this close are the same: after a restart they are a little apart

/** `find` tells what an id stands for, or null (web/shared/catalogue.js); `codeOf`
 * gives the text of an effect somebody wrote, which the players need. */
export function openShow(store, find, { codeOf = () => undefined, wall = Date.now } = {}) {
  const kept = store.read('show'), known = id => !!find(id);
  let { id, params = {}, since, last = null } = kept && (kept.id === null || known(kept.id)) ? kept : { id: FIRST, since: new Date(wall()).toISOString() };
  // Kept by an older version, perhaps with settings that have other names now.
  const present = show => {
    const defaults = show?.params && find(show.id)?.effect?.defaults;
    return defaults ? { ...show, params: renamed(show.params, defaults) } : show;
  };
  params = present({ id, params }).params;
  last = present(last);
  // The computer's clock is used only here, once. From then on all players count
  // from this moment on the clock that never jumps.
  let start = now() - Math.max(0, (wall() - Date.parse(since)) / 1000 || 0);
  let fade_s = FADE_S;
  const listeners = [];

  let unsaved = null;
  function save() {
    clearTimeout(unsaved); unsaved = null;
    // A full disk must not stop the tree.
    try { store.write('show', { id, params, since, last }); } catch (e) { log('show.json not saved:', e.message); }
  }
  const tell = () => { for (const f of listeners) f(); };

  return {
    get: () => ({ id, params, since, fade_s }),
    /** For how long it has been on, by the clock that never jumps. */
    seconds: () => Math.max(0, now() - start),
    /** For the players: an effect with all changes to its settings, and the show's start on their clock. */
    forPlayers() {
      const of = id === null ? null : find(id);
      return { id, effect: of && of.effect.id, params: { ...of?.params, ...params }, start, fade_s, code: of ? codeOf(of.effect.id) : undefined };
    },
    /** When it started, on the clock that never jumps. */
    start: () => start,
    /** The same id again only changes its parameters, where it is now. `from` is
     * the start of another tree's show, to play in step with that one. */
    set(next, changes = {}, over_s = FADE_S, from = undefined) {
      if (next === id && !(Math.abs(from - start) > TOGETHER_S)) {
        params = changes;
        // Tuning sends many of these a second: too many for a memory card.
        unsaved ??= setTimeout(save, SAVE_AFTER_MS);
      } else {
        // After a scan in the dark "on" should not bring its pattern.
        if (next === null && !find(id)?.measuring) last = { id, params };
        const ago_ms = from === undefined ? 0 : 1000 * (now() - from);
        id = next; params = changes; since = new Date(wall() - ago_ms).toISOString(); fade_s = over_s;
        start = from ?? now();
        save();
      }
      tell();
    },
    /** The effect that plays is another one now: the players need to know. */
    renewed: tell,
    /** The picture goes on under another name, as when it is saved as a profile. */
    rename(next, changes = {}) { id = next; params = changes; save(); tell(); },
    /** All settings of what plays, as { effect, settings }. */
    playing() { const of = id === null ? null : find(id); return of && { effect: of.effect.id, settings: { ...of.effect.defaults, ...of.params, ...params } }; },
    /** What was on before the lights went off. */
    last: () => (last && known(last.id) ? last : { id: FIRST, params: {} }),
    onChange(f) { listeners.push(f); },
    close() { if (unsaved) save(); },
  };
}
