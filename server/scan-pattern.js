/* The blinking pattern that is filmed for the scan. What was on before is kept in
 * scans/pattern.json, so it comes back also after a restart in between. */
import { FIRST } from './show.js';
import { tryWrite } from './store.js';

const PATTERN = 'scan';
/** Nobody films longer: the pattern was forgotten. */
const LONGEST_MS = 45 * 60e3;

/** Ends the pattern: what was on before it comes back. */
function putBack({ store, show, find }, before = store.read('scans/pattern')?.before, fade_s = undefined) {
  const isGood = before && (before.id === null || (before.id !== PATTERN && find(before.id)));
  const { id, params } = isGood ? before : { id: FIRST };
  show.set(id, params, fade_s);
}
/** For the start, before the program looks at the time. After a short restart
 * somebody is still filming; after a power cut nobody is, and the pattern would
 * be on at full brightness. A clock that is behind tells nothing. */
export function endOldPattern(store, show, find, wall = Date.now) {
  const { id, since } = show.get(), age_ms = wall() - Date.parse(since);
  const isRecent = age_ms >= 0 && age_ms < LONGEST_MS;
  if (id === PATTERN && !isRecent) putBack({ store, show, find }, undefined, 0);
}

/** `show` is what the tree shows, `find` what an id stands for. */
export function openPattern({ store, show, find }) {
  const isOn = () => show.get().id === PATTERN;
  let before;                            // what was on, { id, params }; undefined: it is in the file
  let since = isOn() ? Date.parse(show.get().since) : 0;
  function end() {
    if (!isOn()) return;
    putBack({ store, show, find }, before);
    before = undefined;
  }
  return {
    /** Whether all LEDs blink their numbers, and it is not used for marking by hand. */
    isBlinking: () => isOn() && !show.get().params?.point,
    /** Shows it, with its settings (web/effects/measuring/scan.js). */
    begin(params) {
      if (!isOn()) {
        before = show.get();
        tryWrite(store, 'scans/pattern', { before });
      }
      since = Date.now();
      show.set(PATTERN, params);
    },
    end,
    endIfForgotten() {
      if (Date.now() - since > LONGEST_MS) end();
    },
  };
}
