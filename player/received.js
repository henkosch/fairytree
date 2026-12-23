/* Pictures of another light program on top of the show (server/received.js). They
 * may go with music, so there is no clock here: the newest one is shown, as soon as
 * it is here. Only the way to them and back to the show is soft.
 */
import { blend, coloursOf, smooth } from './blend.js';

const IN_S = 1.5;                        // no quicker than a show may change when nothing may flash

export function openReceived() {
  let picture = null;                    // the newest one, and the last while it fades
  let isShown = true;                    // it was asked for already
  let glide = { from: 0, to: 0, began: 0, lasts: 0 };          // how much of it is seen, 0..1
  let wake = () => {};

  function shareAt(t) {
    const { from, to, began, lasts } = glide, w = lasts > 0 ? smooth((t - began) / lasts) : Number(t >= began);
    return from + (to - from) * w;
  }
  return {
    /** A new one: `rgb` holds r, g, b of each of the string's LEDs in the layout. */
    add({ rgb }, t) {
      if (glide.to !== 1) glide = { from: shareAt(t), to: 1, began: t, lasts: IN_S };
      picture = coloursOf(Buffer.from(rgb, 'base64'));
      isShown = false;
      wake();
    },
    /** The last one stands still for `rest_s` seconds, and then fades. */
    end({ rest_s, fade_s }, t) {
      if (picture) glide = { from: shareAt(t), to: 0, began: t + rest_s, lasts: fade_s };
    },
    get on() { return picture !== null; },
    /** Whether nothing is seen of the show. */
    covers: t => picture !== null && shareAt(t) === 1,
    /** The show's picture `under` it, with ours on top. */
    over(under, t) {
      const share = shareAt(t);
      if (glide.to === 0 && share === 0) picture = null;
      isShown = true;
      if (!picture || !share) return under;
      return share === 1 ? picture : blend(under, picture, share);
    },
    /** Resolves when there is one that nobody has asked for yet, or after `longest_ms`. */
    async next(longest_ms) {
      if (!isShown) return;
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
