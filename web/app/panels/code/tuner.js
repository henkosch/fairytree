/* The settings of the program, changed with sliders: at once on the screen, and
 * a moment later in the text. What the sliders say is what the file says.
 */
import { settingsInto } from './source.js';

const WRITING_MS = 300;

/** `rewrite(changes)` changes the text of what plays. */
export function openTuner({ writing, runner, rewrite }) {
  let timer = 0;
  let waiting = null;
  function writeNow() {
    clearTimeout(timer);
    const now = waiting;
    waiting = null;
    // Somebody typed meanwhile: their text counts.
    if (!now || runner.live?.text !== now.text || writing.now.text !== now.text) return;
    const changes = settingsInto(now.text, now.settings);
    if (changes.length) rewrite(changes);
  }
  return {
    /** `tuned` are the settings that differ from the program's own. */
    tune(tuned) {
      runner.tune(tuned);
      clearTimeout(timer);
      const { made, text } = runner.live;
      waiting = { text, settings: { ...made.defaults, ...tuned } };
      timer = setTimeout(writeNow, WRITING_MS);
    },
    writeNow,
  };
}
