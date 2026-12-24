/* Pictures that cover the show while they come: those of another light program, and those
 * that go with music. There is no clock in them: the newest one is shown, as soon as it is
 * here. Only the way to them and back to the show is soft. The lights do it so
 * (player/received.js), and the 3D tree of the page (frontend/tree3d/playback.js).
 *
 * Those of a page come over the Wi-Fi of a phone, and at times it holds its breath.
 * What follows such a gap would be a jump, so if they are `eased` it blends in.
 */
import { blend, coloursOf, smooth } from './blend.js';

const GAP = 2.7; // pictures: so long after the one before, some are missing between
const LONGEST_EASE_S = 0.25; // longer than that would be late for the next beat
const IN_S = 1.5; // no quicker than a show may change when nothing may flash

/** For the pictures of one string. */
export function openCovering() {
  let picture = null; // the newest one, and the last while it fades
  let came = -Infinity; // when
  let ease = null; // after a gap: { from: what was seen, began, lasts }
  let glide = { from: 0, to: 0, began: 0, lasts: 0 }; // how much of it is seen, 0..1

  function shareAt(t) {
    const { from, to, began, lasts } = glide;
    const w = lasts > 0 ? smooth((t - began) / lasts) : Number(t >= began);
    return from + (to - from) * w;
  }
  /** What is seen of them, without the show below. */
  function seenAt(t) {
    if (ease && t >= ease.began + ease.lasts) ease = null;
    return ease ? blend(ease.from, picture, smooth((t - ease.began) / ease.lasts)) : picture;
  }
  return {
    /** A new one: `rgb` are the bytes r, g, b of each of the string's LEDs in the layout. `fps` is how many are shown
     * in a second. */
    add({ rgb, eased = false }, t, fps = 30) {
      const gap_s = t - came;
      if (eased && picture && gap_s > GAP / fps) ease = { from: seenAt(t), began: t, lasts: Math.min(gap_s, LONGEST_EASE_S) };
      came = t;
      if (glide.to !== 1) glide = { from: shareAt(t), to: 1, began: t, lasts: IN_S };
      picture = coloursOf(rgb);
    },
    /** The last one stands still for `rest_s` seconds, and then fades. */
    end({ rest_s, fade_s }, t) {
      if (picture) glide = { from: shareAt(t), to: 0, began: t + rest_s, lasts: fade_s };
    },
    /** It stood still for so many seconds, and goes on from there. */
    delay(seconds) {
      came += seconds;
      glide = { ...glide, began: glide.began + seconds };
      if (ease) ease = { ...ease, began: ease.began + seconds };
    },
    get on() {
      return picture !== null;
    },
    /** Whether it is still blending in what came after a gap. */
    get isEasing() {
      return ease !== null;
    },
    /** Whether it changes by itself at that moment, without a new picture. */
    isMoving: t => picture !== null && (ease !== null || shareAt(t) !== glide.to),
    /** Whether nothing is seen of the show. */
    covers: t => picture !== null && shareAt(t) === 1,
    /** The show's picture `under` it, with ours on top. */
    over(under, t) {
      const share = shareAt(t);
      if (glide.to === 0 && share === 0) picture = ease = null;
      if (!picture || !share) return under;
      const seen = seenAt(t);
      return share === 1 ? seen : blend(under, seen, share);
    },
  };
}
