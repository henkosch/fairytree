/* What holds for every show: how bright a tree may be, whether anything may
 * flash, and how many pictures a second there are at most. Each tree has its own
 * brightness; the other two are one answer for the whole home.
 */
import { log } from '../common/log.js';
import { RATES, USUAL_RATE } from '../web/shared/frame-rate.js';

const SAVE_AFTER_MS = 1000, GLIDE_S = 0.6;
export const isBrightness = v => Number.isInteger(v) && v >= 5 && v <= 100;

/** Damaged settings stop every request, but not the tree. */
export function readKept(store, file) {
  try {
    return store.read(file);
  } catch (e) {
    return {};
  }
}
/** Other things are in the same file, so it is read again. */
export function saveInto(store, file, change) {
  try {
    store.write(file, { ...store.read(file), ...change });
  } catch (e) {
    log(`${file}.json not saved:`, e.message);
  }
}

/** What was said about flashing. If nobody can read it, it may have been "never": then nothing may, until
 * somebody says so again or the program starts with settings it can read. */
function isFlashingKept(store) {
  try {
    return store.read('settings').flashing !== false;
  } catch (e) {
    log('nobody can tell whether anything may flash, so nothing may:', e.message);
    return false;
  }
}
/** Whether anything may flash in this home. It is kept in settings.json. */
export function openFlashingRule(store) {
  let allowed = isFlashingKept(store);
  return {
    allowed: () => allowed,
    allow(next) {
      allowed = next;
      saveInto(store, 'settings', { flashing: allowed });
    },
  };
}

/** How many pictures a second the players make at most, in the whole home. It is kept in settings.json. */
export function openFrameRate(store) {
  const kept = readKept(store, 'settings').fps;
  let fps = RATES.includes(kept) ? kept : USUAL_RATE;
  return {
    fps: () => fps,
    set(next) {
      fps = next;
      saveInto(store, 'settings', { fps });
    },
  };
}

/** The brightness of one tree, kept in `file`; `mayFlash()` is the home's answer. */
export function openBrightness(store, { file, mayFlash }) {
  const kept = readKept(store, file).brightness;
  let brightness = isBrightness(kept) ? kept : 100, glide_s = 0;
  const listeners = [];

  let unsaved = null;
  function save() {
    clearTimeout(unsaved);
    unsaved = null;
    saveInto(store, file, { brightness });
  }
  function change(percent, over_s) {
    brightness = percent;
    glide_s = over_s;
    for (const tell of listeners) tell();
  }
  return {
    brightness: () => brightness,
    flashing: mayFlash,
    /** For the players: 0..1, and how many seconds it takes to get there. */
    forPlayers: () => ({ level: brightness / 100, over_s: glide_s }),
    setBrightness(percent) {
      if (percent === brightness) return;
      // A slider sends many of these a second: too many for a memory card.
      unsaved ??= setTimeout(save, SAVE_AFTER_MS);
      change(percent, GLIDE_S);
    },
    /** What nobody drags is kept before anything else happens. If the power goes a moment later, the tree must
     * not shine as in the evening when it comes back at night. */
    setAtOnce(percent, over_s) {
      if (percent === brightness && !unsaved) return;
      change(percent, over_s);
      save();
    },
    onChange(tell) {
      listeners.push(tell);
    },
    close() {
      if (unsaved) save();
    },
  };
}
