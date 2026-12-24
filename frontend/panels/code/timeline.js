/* Which pictures the feed makes next, and how a change blends in. Neither knows the
 * box, the server or the clock of the browser: times are numbers of pictures.
 */
import { FPS } from '../../sandbox/box.js';

/** Pictures in one request. */
const LEAST = 6;
const MOST = 15;
const BLEND = FPS; // pictures; slowly enough not to count as a flash
/** More apart than this from the screen the tree jumps there, less than that is left alone. */
const FAR = 10;
const NEAR = 2;

/** The pictures are numbered from the first one sent, and every answer of the server says which one is due on
 * the tree. `lead` is how much ahead of that they may arrive. */
export function openTimeline(lead) {
  let next = 0; // the number of the next picture
  let ahead = null; // the number of the one that is due, less those of our own clock
  let shift = null; // picture `n` of the tree is number `n + shift` of the effect
  return {
    /** What to make at the time `now` of our clock: { from, count }, and `first`, the number that picture `from` has
     * in the effect; null if it is too early. `onScreen` is the picture that the screen shows, or null if nothing
     * can be said. `isJump`: it does not go on from the last one. */
    batch(now, onScreen) {
      const due = ahead === null ? -lead : now + ahead;
      // Too late for these: go on with ones that still arrive in time.
      const isLate = next <= due;
      if (isLate) next = Math.ceil(due) + LEAST;
      const count = ahead === null ? MOST : Math.min(MOST, Math.floor(due + lead) - next);
      if (count < LEAST) return { isTooEarly: true, isJump: isLate };
      const off = onScreen === null ? 0 : onScreen - due - shift;
      const isFar = shift === null || Math.abs(off) > FAR;
      if (isFar) shift = Math.round((onScreen ?? 0) - due);
      else if (Math.abs(off) > NEAR) shift += Math.sign(off);
      return { from: next, count, first: Math.max(0, next + shift), isJump: isLate || isFar };
    },
    /** They have arrived. `due` is what the server said, and `now` our clock at that moment. */
    arrived({ from, count }, due, now) {
      const told = due - now;
      ahead = ahead === null || Math.abs(told - ahead) > FAR ? told : ahead + 0.2 * (told - ahead);
      next = from + count;
    },
  };
}

/** Every change blends in from the last picture that was sent. A picture is `size` bytes. */
export function openBlending(size) {
  let last = null; // the last picture that was sent
  let isChanged = true;
  let blending = null; // { last, from }: out of which picture, and since which number
  return {
    get isEmpty() {
      return last === null;
    },
    /** What comes next does not go on from the last picture. */
    change() {
      isChanged = true;
    },
    /** Pictures from number `from` on are to be made: if something has changed they blend in. */
    begin(from) {
      if (!isChanged) return;
      blending = last && { last, from };
      isChanged = false;
    },
    /** These `count` pictures as they are sent. `made` is null if there are none: then the last one stands still. */
    mix(made, from, count) {
      const pictures = new Uint8Array(count * size);
      for (let k = 0; k < count; k++) {
        const one = pictures.subarray(k * size, (k + 1) * size);
        one.set(made ? made.subarray(k * size, (k + 1) * size) : last);
        const share = made && blending ? (from + k + 1 - blending.from) / BLEND : 1;
        if (share >= 1) continue;
        for (let j = 0; j < size; j++) one[j] = Math.round(blending.last[j] + (one[j] - blending.last[j]) * share);
      }
      return pictures;
    },
    sent(pictures) {
      last = pictures.subarray(pictures.length - size);
    },
  };
}
