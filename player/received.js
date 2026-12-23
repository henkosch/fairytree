/* Pictures of another light program on top of the show (server/received.js), or of a
 * page that hears music (server/live.js). They go with music, so there is no clock
 * here: the newest one is shown, as soon as it is here. Only the way to them and back
 * to the show is soft.
 *
 * Those of a page come over the Wi-Fi of a phone, and at times it holds its breath.
 * What follows such a gap would be a jump, so if they are `eased` it blends in.
 */
import { blend, coloursOf, smooth } from './blend.js';

const GAP = 2.7;                         // pictures: so long after the one before, some are missing between
const LONGEST_EASE_S = 0.25;             // longer than that would be late for the next beat
const IN_S = 1.5;                        // no quicker than a show may change when nothing may flash

export function openReceived() {
  let picture = null;                    // the newest one, and the last while it fades
  let came = -Infinity;                  // when
  let ease = null;                       // after a gap: { from: what was seen, began, lasts }
  let isShown = true;                    // it was asked for already
  let glide = { from: 0, to: 0, began: 0, lasts: 0 };          // how much of it is seen, 0..1
  let wake = () => {};

  function shareAt(t) {
    const { from, to, began, lasts } = glide, w = lasts > 0 ? smooth((t - began) / lasts) : Number(t >= began);
    return from + (to - from) * w;
  }
  /** What is seen of them, without the show below. */
  function seenAt(t) {
    if (ease && t >= ease.began + ease.lasts) ease = null;
    return ease ? blend(ease.from, picture, smooth((t - ease.began) / ease.lasts)) : picture;
  }
  return {
    /** A new one: `rgb` holds r, g, b of each of the string's LEDs in the layout. `fps` is how many the lights show
     * in a second, and a page sends no more. */
    add({ rgb, eased = false }, t, fps = 30) {
      const gap_s = t - came;
      if (eased && picture && gap_s > GAP / fps) ease = { from: seenAt(t), began: t, lasts: Math.min(gap_s, LONGEST_EASE_S) };
      came = t;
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
      if (glide.to === 0 && share === 0) picture = ease = null;
      isShown = true;
      if (!picture || !share) return under;
      const seen = seenAt(t);
      return share === 1 ? seen : blend(under, seen, share);
    },
    /** Resolves when there is something new to be shown, or after `longest_ms`. */
    async next(longest_ms) {
      if (!isShown || ease) return;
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
