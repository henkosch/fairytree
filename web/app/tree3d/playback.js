/* What plays on the 3D tree, picture by picture, and how one effect blends into
 * the next. It knows nothing of 3D.
 *
 * A show here is { effect, params, draw: [one drawer per string], start }, on the
 * clock of performance.now(), in seconds.
 */
import { drawer } from '../../effects/draw.js';

const FPS = 30; // the strings get this many frames a second, so the picture steps the same way
const SWITCH_S = 1; // blending into another effect, as on the real tree
const TUNE_S = 0.4; // blending into new settings

/** So much of what one is blending out of is left, 1 to 0, after a share of the time. */
const leftAfter = share => 1 - share * share * (3 - 2 * share);
/** These pictures with so much of the old ones in them. */
function blended(pictures, old, keep) {
  return pictures.map((leds, s) =>
    leds.map((colour, i) => {
      const was = old[s]?.[i] || colour;
      return colour.map((value, c) => value + (was[c] - value) * keep);
    }),
  );
}

export function openPlayback() {
  let sizes = []; // how many LEDs each string has
  let playing = null;
  let leaving = null; // what it is blending out of: a show, or a still { picture }, with { from, lasts }
  let pausedAt = null; // in milliseconds
  let shown = null; // the pictures that were drawn last
  let shownFrame = null; // their number

  const clock = () => (pausedAt ?? performance.now()) / 1000;
  const drawers = (effect, params) => sizes.map((_, s) => drawer(effect, params, s + 1));
  function picturesOf(show) {
    if (show.picture) return show.picture;
    const time = Math.floor(Math.max(0, clock() - show.start) * FPS) / FPS;
    return show.draw.map(draw => draw(time));
  }
  /** Everything goes on from where it stood. */
  function goOn() {
    if (pausedAt === null) return;
    const stood = (performance.now() - pausedAt) / 1000;
    pausedAt = null;
    for (const show of [playing, leaving]) if (show?.start !== undefined) show.start += stood;
    if (leaving) leaving.from += stood;
  }
  function blendOut(pictures) {
    const share = leaving.lasts > 0 ? Math.min(1, (clock() - leaving.from) / leaving.lasts) : 1;
    const keep = leftAfter(share);
    if (keep > 0) return blended(pictures, picturesOf(leaving), keep);
    leaving = null;
    return pictures;
  }

  return {
    clock,
    goOn,
    get isPaused() {
      return pausedAt !== null;
    },
    pause(on) {
      if (on === (pausedAt !== null)) return;
      if (on) pausedAt = performance.now();
      else goOn();
      shownFrame = null;
    },
    /** Seconds since the playing effect started. */
    seconds: () => (playing ? clock() - playing.start : 0),
    /** Another one blends in over a second and starts at `at` seconds; the same one takes over the new settings
     * where it is now, unless `at` moves it. `blend` is another time to blend, in seconds. */
    play(effect, params, { at, blend }) {
      const isSame = playing?.effect === effect;
      const next = { effect, params, draw: drawers(effect, params) };
      next.start = at === undefined && isSame ? playing.start : clock() - (at || 0);
      // Tapped again while still blending: go on from the picture as it is. While
      // a slider is dragged the running short blend goes on instead of starting over.
      if (playing && !(isSame && leaving)) {
        const before = leaving ? { picture: shown } : playing;
        leaving = { ...before, from: clock(), lasts: blend ?? (isSame ? TUNE_S : SWITCH_S) };
      }
      playing = next;
      shownFrame = null;
    },
    /** From now on it plays on strings with so many LEDs, on the tree that the effects draw on (useTree). */
    setSizes(next) {
      sizes = next;
      shown = shownFrame = leaving = null;
      if (playing) playing.draw = drawers(playing.effect, playing.params);
    },
    /** The next picture is only of what plays now. */
    cut() {
      leaving = null;
      shownFrame = null;
    },
    /** The pictures of this moment, a list of colours for each string; null if they are the same as before.
     * With `again` they are wanted in any case. */
    next({ again }) {
      if (!playing) return null;
      const frame = Math.floor((clock() - playing.start) * FPS);
      if (!again && frame === shownFrame) return null;
      shownFrame = frame;
      let pictures = picturesOf(playing);
      if (pictures.includes(null)) {
        // A program in a box that has no picture yet: what was before goes on.
        if (!leaving) return null;
        leaving.from = clock();
        pictures = picturesOf(leaving);
      } else if (leaving) pictures = blendOut(pictures);
      shown = pictures;
      return pictures;
    },
  };
}
