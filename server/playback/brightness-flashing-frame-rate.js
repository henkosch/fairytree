/* What holds for whatever is on: how bright a tree may be, whether anything may
 * flash, and how many pictures a second there are at most. Each tree has its own
 * brightness; the other two are one answer for the whole home.
 */
import { log } from '../../shared/node/log.js';
import { RATES, USUAL_RATE } from '../../shared/frame-rate.js';
import { saveInto } from '../storage/store.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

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
    /** An error if it cannot be kept, and then everything is as before. But "never" holds until the next start all
     * the same: a full disk must not make anything flash. */
    allow(next) {
      if (!next) allowed = false;
      saveInto(store, 'settings', { flashing: next });
      allowed = next;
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
      saveInto(store, 'settings', { fps: next });
      fps = next;
    },
  };
}

/** The brightness of one tree, kept in `file`; `mayFlash()` is the home's answer. */
export function openBrightness(store, { file, mayFlash }) {
  const kept = readKept(store, file).brightness;
  let brightness = isBrightness(kept) ? kept : 100, glide_s = 0;
  let cover = null;                      // another one that is seen for a moment (moment.js), and never kept
  const listeners = [];

  // A slider sends many of these a second: too many for a memory card. The first one is kept at once, so whoever
  // sent it hears if that is not possible, and of those that follow only the last.
  let saved = brightness, resting = null, isWaiting = false;
  const saving = openSaveWithRetry(() => save(brightness));
  function save(percent) {
    saveInto(store, file, { brightness: percent });
    saved = percent;
    saving.isKept();
    clearTimeout(resting);
    resting = setTimeout(saveLast, SAVE_AFTER_MS);
  }
  function saveLast() {
    resting = null;
    if (!isWaiting) return;
    isWaiting = false;
    saving.tryIt();
    // Nobody waits for an answer any more, but the page says it. What is not kept does not stay, unless it is darker.
    if (brightness > saved) change(saved, GLIDE_S);
  }
  function tell(over_s) {
    glide_s = over_s;
    for (const hear of listeners) hear();
  }
  function change(percent, over_s) {
    brightness = percent;
    tell(over_s);
  }
  return {
    brightness: () => brightness,
    /** The one that is seen. */
    asSeen: () => cover ?? brightness,
    flashing: mayFlash,
    /** Whether it could not be saved, and nobody was told in an answer. */
    isUnsaved: saving.isMissing,
    /** For the players: 0..1, and how many seconds it takes to get there. */
    forPlayers: () => ({ level: (cover ?? brightness) / 100, over_s: glide_s }),
    /** Somebody sets it. An error if it cannot be kept. Then it stays as it was, but for a darker one, which holds until
     * the next start: with a full disk, too, one can dim the tree. */
    setBrightness(percent) {
      if (percent === brightness && (resting || percent === saved)) return;
      if (resting) isWaiting = true;
      else if (percent === saved) saving.isKept();
      else {
        try {
          save(percent);
        } catch (e) {
          if (percent < brightness) {
            change(percent, GLIDE_S);
            saving.failed(e);
          }
          throw e;
        }
      }
      if (percent !== brightness) change(percent, GLIDE_S);
    },
    /** The program sets it, and it holds in any case. It is kept before anything else happens: if the power goes
     * a moment later, the tree must not shine as in the evening when it comes back at night. */
    setAtOnce(percent, over_s) {
      const isOther = percent !== brightness;
      isWaiting = false;
      brightness = percent;
      if (percent === saved) saving.isKept();
      else saving.tryIt();
      if (isOther) change(percent, over_s);
    },
    /** Another one for a moment, in percent, or null: back to the one that holds. */
    cover(percent) {
      if (percent === cover) return;
      cover = percent;
      tell(GLIDE_S);
    },
    onChange(hear) {
      listeners.push(hear);
    },
    /** Keeps at once what waits to be kept. */
    saveNow() {
      clearTimeout(resting);
      isWaiting ||= saving.isMissing();
      saveLast();
    },
    close() {
      if (isWaiting) saving.tryIt();
      isWaiting = false;
      saving.close();
      clearTimeout(resting);
      resting = null;
    },
  };
}
