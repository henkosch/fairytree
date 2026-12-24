/* An effect that somebody wrote is drawn in a sandbox, which takes a moment to answer. Its
 * pictures are asked for ahead of their time, but nobody knows what a microphone will hear. So
 * those to a microphone are asked for one at a time, each when the one before is there, and
 * what is shown is the last: a picture or two later than an effect of ours.
 */
import { pictureOf } from '../flashing.js';

const FPS = 30;

/** `run` makes the pictures (player/drawing/effect-run.js, frontend/sandbox/sandboxed-effect.js), and `heard` is what
 * the microphone hears (heard.js). Returns pictureAt(second, moment, params): the last picture there is of the whole
 * tree, for each string its colours, null for none yet. If the effect made a mistake instead, that is thrown, once. The
 * times are as in to-sound.js. */
export function openOnDemand(run, heard) {
  let picture = null;
  let mistake = null;
  let isWaiting = false;
  let told = -Infinity; // up to this moment the run knows what was heard

  async function ask(second, moment, params) {
    const pieces = heard.after(told);
    told = pieces.at(-1)?.at ?? told;
    const { frames } = await run.frames(second * FPS, 1, params, { fps: FPS, to: { pieces, moment } });
    picture = pictureOf(frames, run.leds);
  }
  return (second, moment, params) => {
    const thrown = mistake;
    mistake = null;
    if (thrown) throw thrown;
    if (!isWaiting) {
      isWaiting = true;
      ask(second, moment, params)
        .catch(e => (mistake = e))
        .finally(() => (isWaiting = false));
    }
    return picture;
  };
}
