/* Pictures of another light program on top of the show (server/received.js), or of what
 * hears music (server/quick-way.js), for the lights of one string. How they cover it is in
 * web/shared/covering.js; here is only that the player is woken up as soon as one comes.
 */
import { openCovering } from '../web/shared/covering.js';

export function openReceived() {
  const covering = openCovering();
  let isShown = true;                    // the newest one was asked for already
  let wake = () => {};
  return {
    /** A new one: `rgb` holds r, g, b of each of the string's LEDs in the layout. `fps` is how many the lights show
     * in a second, and a page sends no more. */
    add({ rgb, eased }, t, fps) {
      covering.add({ rgb: Buffer.from(rgb, 'base64'), eased }, t, fps);
      isShown = false;
      wake();
    },
    end: covering.end,
    get on() { return covering.on; },
    covers: covering.covers,
    over(under, t) {
      isShown = true;
      return covering.over(under, t);
    },
    /** Resolves when there is something new to be shown, or after `longest_ms`. */
    async next(longest_ms) {
      if (!isShown || covering.isEasing) return;
      await new Promise(resolve => {
        const timer = setTimeout(resolve, longest_ms);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = () => {};
    },
  };
}
