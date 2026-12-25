/* The blinking pattern that is filmed for the scan. What was on before is kept in
 * scans/pattern.json, so it comes back also after a restart in between. */
import { FIRST } from '../playback/current-show.js';
import { tryWrite } from '../storage/store.js';

const PATTERN = 'scan';
/** Nobody films longer: the pattern was forgotten. */
const LONGEST_MS = 45 * 60e3;

const keptBefore = store => store.read('scans/pattern')?.before;
/** Ends the pattern: what was on before it comes back. */
function putBack({ show, find }, before, fade_s) {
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
  if (id === PATTERN && !isRecent) putBack({ show, find }, keptBefore(store), 0);
}

/** `show` is what the tree shows, `find` what an id stands for. */
export function openPattern({ store, show, find }) {
  const isOn = () => show.get().id === PATTERN;
  let before = null;                     // what was on, { id, params }; null: it is in the file
  let since = isOn() ? Date.parse(show.get().since) : 0;
  const isBlinking = () => isOn() && !show.get().params?.point;
  function end() {
    if (!isOn()) return;
    putBack({ show, find }, before ?? keptBefore(store));
    before = null;
  }
  return {
    /** Whether all LEDs blink their numbers, and it is not used for marking by hand. */
    isBlinking,
    /** For each string how many LEDs blink one number, as it is on now; none if nothing blinks. */
    sharing: () => (isBlinking() && show.get().params?.sharing) || [],
    /** Shows it, with its settings (effects/measuring/scan.js). */
    begin(params) {
      if (!isOn()) {
        before = show.get();
        tryWrite(store, 'scans/pattern', { before });
      }
      since = Date.now();
      show.set(PATTERN, params);
    },
    /** Goes on with other settings. */
    change(params) {
      show.set(PATTERN, { ...show.get().params, ...params });
    },
    end,
    endIfForgotten() {
      if (Date.now() - since > LONGEST_MS) end();
    },
  };
}
