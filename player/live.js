/* Pictures from a browser, on top of the show: somebody writes an effect there
 * and tries it on the real tree (server/live.js). They come numbered, 30 for each
 * second since `start` on our clock, and ahead of time, so a slow Wi-Fi is not
 * seen. The clock alone says which one is due: that keeps the strings in step.
 * When the next one is late the last one stays, and what comes after it blends in.
 * At the end the picture that is shown stands still and fades: what is still
 * waiting may be just what somebody wanted to end.
 */
const FPS = 30, IN_S = 1, OUT_S = 1, BRIDGE_S = 1;
const BLACK = [0, 0, 0];
const soft = w => { const v = Math.min(1, Math.max(0, w)); return v * v * (3 - 2 * v); };
const mix = (a, b, w) => Math.round(a + (b - a) * w);

export function openLive() {
  let start = null, end = 0, out = OUT_S;    // on our clock; `end` is when it begins to fade, and `out` how long that takes
  let since = null;                      // when the first picture is due, and with it the fade from the show
  let pictures = [];                     // { number, rgb }, the first is the one that is shown
  let stood = null;                      // the picture that had to stay on for too long, and until when: { picture, at }
  let latest = -Infinity;                // the last moment that was shown
  let shown = null, held = null;         // what was seen last: { picture, seen }, and the same while it fades out

  const drop = t => { while (pictures[1]?.number <= (t - start) * FPS + 1e-3) pictures.shift(); };
  /** How much of it is seen, 0..1. */
  function share(t) {
    if (held) {
      const seen = held.seen * (1 - soft((t - end) / out));
      if (t > end + out) start = held = null;
      return seen;
    }
    return since === null ? 0 : soft((t - since) / IN_S);
  }
  /** The picture of second `t`. Between two it is a mixture, for lights that take another number a second. Those
   * that take as many get the nearest one: a mixture would dim whatever lights up in one picture only. */
  function pictureAt(t, fps) {
    drop(t);
    const [now, next] = pictures, apart = next && next.number - now.number;
    let w = next ? Math.max(0, ((t - start) * FPS - now.number) / apart) : 0;
    if (fps === FPS && apart === 1 && w >= 0.5) { pictures.shift(); return pictureAt(t, fps); }
    if (fps === FPS && apart === 1) w = 0;
    const due = Array.from({ length: now.rgb.length / 3 }, (_, i) => [0, 1, 2].map(c => mix(now.rgb[3 * i + c], next ? next.rgb[3 * i + c] : 0, w)));
    if (!stood) return due;
    const { picture, at } = stood, back = (t - at) / BRIDGE_S;
    if (back >= 1) { stood = null; return due; }
    return due.map((px, i) => px.map((v, c) => mix(picture[i][c], v, back)));
  }
  return {
    /** It begins, or it ends: { start, end, fade_s }. A second end only changes how fast it goes on from where it is. */
    set(next, t) {
      if (next.start !== start) { start = next.start; pictures = []; since = stood = shown = held = null; }
      if (next.end === undefined) return;
      held = held ? { ...held, seen: share(t) } : shown;
      end = next.end; out = next.fade_s ?? OUT_S; pictures = []; since = null;
      if (!held) start = null;             // nothing of it was seen yet
    },
    /** Pictures from number `from` on, one after the other: `rgb` holds r, g, b of each of the string's LEDs in the layout. */
    add({ from, leds, rgb }, t) {
      if (start === null || held) return;
      const all = Buffer.from(rgb, 'base64'), size = 3 * leds;
      if (!all.length) return;             // a string without a place on the tree
      since ??= Math.max(start + from / FPS, t);           // later than `start` for a player that was started again
      if (pictures.length && pictures.at(-1).number < Math.floor((t - start) * FPS)) stood = { picture: pictureAt(t, FPS), at: t };
      for (let k = 0; k * size < all.length; k++) pictures.push({ number: from + k, rgb: all.subarray(k * size, (k + 1) * size) });
      drop(t);                             // also while nothing is played, or they would pile up
    },
    get on() { return start !== null; },
    /** Whether nothing is seen of the show. */
    covers: t => share(t) === 1,
    /** The show's picture `under` it, with ours on top, for lights that take `fps` a second. */
    over(under, t, fps = FPS) {
      // Another show below has other frame times: its next one may be due before our last. Nothing here ever goes back.
      t = latest = Math.max(latest, t);
      const seen = share(t);
      if (!seen) return under;
      const ours = held?.picture ?? pictureAt(t, fps);
      if (!held) shown = { picture: ours, seen };
      if (seen === 1) return ours;
      return Array.from({ length: Math.max(under.length, ours.length) }, (_, i) => (ours[i] || BLACK).map((v, c) => mix((under[i] || BLACK)[c], v, seen)));
    },
  };
}
