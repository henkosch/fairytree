/* Draws an effect that moves to sound (sound.js): to what a microphone hears, or to the
 * made-up rhythm if there is none, and one blends into the other. Where nothing may flash the
 * pictures to a microphone are made soft (calming.js), for nobody knows what will be heard.
 * The made-up rhythm needs none of that: everybody knows it, and it was looked at before.
 */
import { strings } from '../draw.js';
import { openCalming } from './calming.js';

const mixed = (from, to, share) =>
  to.map((string, s) =>
    string.map((colour, i) => colour.map((value, c) => Math.round(from[s][i][c] + (value - from[s][i][c]) * share))),
  );

/** `heard` is what the microphone hears (heard.js), and `mayFlash()` whether anything may.
 * `draw(second, sound, which, moment)` gives the pictures of these strings, 0 being the first, to a sound, or without one
 * to the made-up rhythm; null if there are none yet. Returns pictures(second, moment) of those in `which`: `second` is
 * that of the show, `moment` the same on the clock of the microphone. */
export function openToSound({ heard, mayFlash, which, draw }) {
  let calm = null;
  /** What is seen of a string alone depends on all of them. */
  function calmed(second, sound, moment) {
    const pictures = draw(second, sound, strings().map((_, s) => s), moment);
    if (!pictures) return null;
    calm ??= openCalming(strings());
    const soft = calm(pictures, second);
    return which.map(s => soft[s]);
  }
  return (second, moment) => {
    const share = heard.shareAt(moment);
    const madeUp = share < 1 ? draw(second, undefined, which) : null;
    if (share === 0) {
      calm = null;
      return madeUp;
    }
    const sound = heard.at(moment);
    const live = mayFlash() ? draw(second, sound, which, moment) : calmed(second, sound, moment);
    if (!live || !madeUp) return live ?? madeUp;
    return mixed(madeUp, live, share);
  };
}
