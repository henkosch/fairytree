/* Pictures from a browser, on top of the show: somebody writes an effect there
 * and tries it on the real tree (server/live.js). They come numbered, 30 for each
 * second since `start` on our clock, and ahead of time, so a slow Wi-Fi is not
 * seen. The clock alone says which one is due: that keeps the strings in step.
 * When the next one is late the last one stays, and what comes after it blends in.
 * At the end the picture that is shown stands still and fades: what is still
 * waiting may be just what somebody wanted to end.
 */
const FPS = 30;
const IN_S = 1;                          // the fade from the show to them
const OUT_S = 1;                         // and back, if nothing else is said
const BRIDGE_S = 1;                      // from a picture that had to stay too long to what comes after it
const BLACK = [0, 0, 0];

function smooth(share) {
  const w = Math.min(1, Math.max(0, share));
  return w * w * (3 - 2 * w);
}
const mix = (a, b, w) => Math.round(a + (b - a) * w);
const coloursOf = rgb => Array.from({ length: rgb.length / 3 }, (_, i) => [rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]]);
/** One picture turning into another, for as many LEDs as the longer one has. */
function blend(from, to, w) {
  return Array.from({ length: Math.max(from.length, to.length) }, (_, i) => {
    const was = from[i] || BLACK;
    return (to[i] || BLACK).map((v, c) => mix(was[c], v, w));
  });
}

export function openLive() {
  let start = null;                      // when picture 0 is due, on our clock. Null: there are none
  let end = { at: 0, lasts: OUT_S };     // when it begins to fade, and how long that takes
  let since = null;                      // when the first picture is due, and with it the fade from the show
  let pictures = [];                     // { number, rgb }, the first is the one that is shown
  let stood = null;                      // a picture that had to stay on for too long, and until when: { picture, at }
  let latest = -Infinity;                // the last moment that was shown
  let shown = null;                      // what was seen last: { picture, seen }, `seen` being the share of it, 0..1
  let held = null;                       // the same while it fades out

  const numberAt = t => (t - start) * FPS;
  function dropOld(t) {
    while (pictures[1]?.number <= numberAt(t) + 1e-3) pictures.shift();
  }
  /** How much of it is seen, 0..1. */
  function shareAt(t) {
    if (!held) return since === null ? 0 : smooth((t - since) / IN_S);
    if (t > end.at + end.lasts) {
      held = null;
      start = null;
      return 0;
    }
    return held.seen * (1 - smooth((t - end.at) / end.lasts));
  }
  /** The picture that is due. Between two it is a mixture, for lights that take another number a second. Those
   * that take as many get the nearest one: a mixture would dim whatever lights up in one picture only. */
  function duePicture(t, fps) {
    dropOld(t);
    const [now, next] = pictures;
    if (!next) return coloursOf(now.rgb);
    const apart = next.number - now.number;
    const w = Math.max(0, (numberAt(t) - now.number) / apart);
    const inStep = fps === FPS && apart === 1;
    if (!inStep) return blend(coloursOf(now.rgb), coloursOf(next.rgb), w);
    if (w < 0.5) return coloursOf(now.rgb);
    pictures.shift();
    return duePicture(t, fps);
  }
  function pictureAt(t, fps) {
    const due = duePicture(t, fps);
    const back = stood ? (t - stood.at) / BRIDGE_S : 1;
    if (back < 1) return blend(stood.picture, due, back);
    stood = null;
    return due;
  }
  function forget() {
    pictures = [];
    since = null;
  }
  return {
    /** It begins, or it ends: { start, end, fade_s }. A second end only changes how fast it goes on
     * from where it is. */
    set(next, t) {
      if (next.start !== start) {
        start = next.start;
        forget();
        stood = null;
        shown = null;
        held = null;
      }
      if (next.end === undefined) return;
      held = held ? { ...held, seen: shareAt(t) } : shown;
      end = { at: next.end, lasts: next.fade_s ?? OUT_S };
      forget();
      if (!held) start = null;             // nothing of it was seen yet
    },
    /** Pictures from number `from` on, one after the other: `rgb` holds r, g, b of each of the string's
     * LEDs in the layout. */
    add({ from, leds, rgb }, t) {
      if (start === null || held) return;
      const all = Buffer.from(rgb, 'base64');
      const size = 3 * leds;
      if (!all.length) return;             // a string without a place on the tree
      since ??= Math.max(start + from / FPS, t);           // later than `start` for a player that was started again
      const isLate = pictures.length && pictures.at(-1).number < Math.floor(numberAt(t));
      if (isLate) stood = { picture: pictureAt(t, FPS), at: t };
      for (let k = 0; k * size < all.length; k++) {
        pictures.push({ number: from + k, rgb: all.subarray(k * size, (k + 1) * size) });
      }
      dropOld(t);                          // also while nothing is played, or they would pile up
    },
    get on() { return start !== null; },
    /** Whether nothing is seen of the show. */
    covers: t => shareAt(t) === 1,
    /** The show's picture `under` it, with ours on top, for lights that take `fps` a second. */
    over(under, t, fps = FPS) {
      // Another show below has other frame times: its next one may be due before our last. Nothing here ever goes back.
      latest = Math.max(latest, t);
      const seen = shareAt(latest);
      if (!seen) return under;
      const picture = held?.picture ?? pictureAt(latest, fps);
      if (!held) shown = { picture, seen };
      return seen === 1 ? picture : blend(under, picture, seen);
    },
  };
}
