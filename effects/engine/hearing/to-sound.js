/* Draws an effect that moves to sound (sound.js): to what a microphone hears, or to the
 * made-up rhythm if there is none, and one blends into the other. These effects are made to
 * be bright and to leap with the music, whatever that does. So where nothing may flash, all
 * that is seen of them is made soft (calming.js).
 */
import { strings } from '../draw.js';
import { openCalming } from './calming.js';

const mixed = (from, to, share) =>
  to.map((string, s) =>
    string.map((colour, i) => colour.map((value, c) => Math.round(from[s][i][c] + (value - from[s][i][c]) * share))),
  );

/** `heard` is what the microphone hears (heard.js), and `mayFlash()` whether anything may.
 * `draw(second, which, sound, moment)` gives the pictures of these strings, 0 being the first, to a sound, or without one
 * to the made-up rhythm; null if there are none yet. Returns pictures(second, moment) of those in `which`: `second` is
 * that of the show, `moment` the same on the clock of the microphone. */
export function openToSound({ heard, mayFlash, which, draw }) {
  let calm = null;
  /** The pictures of some strings as they are meant: to the microphone, to the rhythm, or some of both. */
  function drawn(second, moment, some) {
    const share = heard.shareAt(moment);
    const madeUp = share < 1 ? draw(second, some) : null;
    const live = share > 0 ? draw(second, some, heard.at(moment), moment) : null;
    return live && madeUp ? mixed(madeUp, live, share) : (live ?? madeUp);
  }
  /** What is seen of a string alone depends on all of them. */
  function calmed(second, moment) {
    const pictures = drawn(second, moment, strings().map((_, s) => s));
    if (!pictures) return null;
    calm ??= openCalming(strings());
    const soft = calm(pictures, second);
    return which.map(s => soft[s]);
  }
  return (second, moment) => {
    if (!mayFlash()) return calmed(second, moment);
    calm = null;
    return drawn(second, moment, which);
  };
}
