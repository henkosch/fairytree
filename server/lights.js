/* What holds for every show: how bright the tree may be, and whether anything
 * may flash. Both are in settings.json. With several trees each has its own
 * brightness, those after the first in their tree.json; what may flash is one
 * answer for the whole home.
 */
import { log } from '../common/log.js';

const SAVE_AFTER_MS = 1000, GLIDE_S = 0.6;
export const isBrightness = v => Number.isInteger(v) && v >= 5 && v <= 100;

/** `home` is that of the first tree, for all others. */
export function openLights(store, home = null) {
  const file = home ? 'tree' : 'settings';
  // Damaged settings stop every request, but not the tree.
  const kept = (() => { try { return store.read(file); } catch (e) { return {}; } })();
  let brightness = isBrightness(kept.brightness) ? kept.brightness : 100, flashing = kept.flashing !== false;
  let glide = 0;
  const listeners = [];

  let unsaved = null;
  function save() {
    clearTimeout(unsaved); unsaved = null;
    // Read again: the password is in there too.
    try { store.write(file, { ...store.read(file), brightness, ...(!home && { flashing }) }); } catch (e) { log(`${file}.json not saved:`, e.message); }
  }
  return {
    brightness: () => brightness,
    flashing: () => (home ? home.flashing() : flashing),
    /** For the players: 0..1, and how many seconds it takes to get there. */
    forPlayers: () => ({ level: brightness / 100, over_s: glide }),
    setBrightness(percent, over_s = GLIDE_S) {
      if (percent === brightness) return;
      brightness = percent; glide = over_s;
      // A slider sends many of these a second: too many for a memory card.
      unsaved ??= setTimeout(save, SAVE_AFTER_MS);
      for (const tell of listeners) tell();
    },
    setFlashing(allowed) { flashing = allowed; save(); },
    onChange(tell) { listeners.push(tell); },
    close() { if (unsaved) save(); },
  };
}
