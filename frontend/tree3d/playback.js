/* What plays on the 3D tree, picture by picture, and how one effect blends into
 * the next. It knows nothing of 3D.
 *
 * A show here is { effect, params, picturesAt, start }, on the clock of
 * performance.now(), in seconds. picturesAt(second, moment) gives the pictures of all
 * strings, null while there are none yet; `moment` is the same on that clock.
 */
import { drawer } from '../../effects/engine/draw.js';
import { openOnDemand } from '../../effects/engine/hearing/on-demand.js';
import { openHeard } from '../../effects/engine/hearing/heard.js';
import { openToSound } from '../../effects/engine/hearing/to-sound.js';
import { openCovering } from '../../shared/covering.js';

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
  let shown = null; // the show's pictures that were drawn last
  let shownFrame = null; // their number
  let coverings = []; // for each string what lies over the show (shared/covering.js)
  let isFresh = false; // there is a new one that was not seen yet
  const heard = openHeard(); // what a microphone hears, for effects that move to sound
  let mayFlash = true;

  const clock = () => (pausedAt ?? performance.now()) / 1000;
  /** What draws all strings. */
  function drawing(effect, params) {
    const draws = sizes.map((_, s) => drawer(effect, params, s + 1));
    const drawn = (second, sound) => {
      const pictures = draws.map(draw => draw(second, sound));
      // A program in a box may have none yet.
      return pictures.includes(null) ? null : pictures;
    };
    return effect.sound ? toSound(effect, params, drawn) : second => drawn(second);
  }
  function toSound(effect, params, drawn) {
    const asked = effect.run && openOnDemand(effect.run, heard);
    /** One that somebody wrote is drawn in a box. Its mistakes are shown where it is written. */
    function live(second, sound, moment) {
      if (!asked) return drawn(second, sound);
      try {
        return asked(second, moment, params);
      } catch (e) {
        return null;
      }
    }
    return openToSound({
      heard,
      mayFlash: () => mayFlash,
      which: sizes.map((_, s) => s),
      draw: (second, which, sound, moment) => (sound ? live(second, sound, moment) : drawn(second)),
    });
  }
  function picturesOf(show) {
    if (show.picture) return show.picture;
    const second = Math.floor(Math.max(0, clock() - show.start) * FPS) / FPS;
    return show.picturesAt(second, show.start + second);
  }
  /** Everything goes on from where it stood. */
  function goOn() {
    if (pausedAt === null) return;
    const stood = (performance.now() - pausedAt) / 1000;
    pausedAt = null;
    for (const show of [playing, leaving]) if (show && !show.picture) show.start += stood;
    if (leaving) leaving.from += stood;
    for (const covering of coverings) covering.delay(stood);
  }
  /** The next pictures of the show; null if it has none yet. */
  function ofShow() {
    const pictures = picturesOf(playing);
    if (pictures) return leaving ? blendOut(pictures) : pictures;
    // A program in a box that has no picture yet: what was before goes on.
    if (!leaving) return null;
    leaving.from = clock();
    return picturesOf(leaving);
  }
  function blendOut(pictures) {
    const share = leaving.lasts > 0 ? Math.min(1, (clock() - leaving.from) / leaving.lasts) : 1;
    const keep = leftAfter(share);
    if (keep > 0) return blended(pictures, picturesOf(leaving) ?? pictures, keep);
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
    play(effect, params, { at = null, blend }) {
      const isSame = playing?.effect === effect;
      const next = { effect, params, picturesAt: drawing(effect, params) };
      next.start = at === null && isSame ? playing.start : clock() - (at || 0);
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
      coverings = sizes.map(openCovering);
      if (playing) playing.picturesAt = drawing(playing.effect, playing.params);
    },
    /** What a microphone hears, the next pieces of it (effects/engine/hearing/sound.js); null: nobody listens any more. */
    hear(pieces) {
      if (pieces) heard.add(pieces);
      else heard.end(clock());
    },
    /** Whether anything may flash. If not, what moves to a microphone is made soft. */
    allowFlashing(allowed) {
      mayFlash = allowed;
    },
    /** Lays a picture over what plays, r, g, b of every LED, string after string, until uncover(). The first comes in
     * softly. Returns whether it fits: another tree may just have been put up. */
    cover(bytes) {
      if (bytes.length !== 3 * sizes.reduce((sum, count) => sum + count, 0)) return false;
      let at = 0;
      sizes.forEach((count, s) => {
        coverings[s].add({ rgb: bytes.subarray(at, at + 3 * count), eased: true }, clock());
        at += 3 * count;
      });
      isFresh = true;
      return true;
    },
    /** The last one stands still for `rest_s` seconds, and then fades. */
    uncover(how) {
      for (const covering of coverings) covering.end(how, clock());
    },
    /** The next picture is only of what plays now. */
    cut() {
      leaving = null;
      coverings = sizes.map(openCovering);
      shownFrame = null;
    },
    /** The pictures of this moment, a list of colours for each string; null if they are the same as before.
     * With `again` they are wanted in any case. */
    next({ again }) {
      if (!playing) return null;
      const now = clock();
      const frame = Math.floor((now - playing.start) * FPS);
      const isMoving = isFresh || (pausedAt === null && coverings.some(covering => covering.isMoving(now)));
      if (!again && !isMoving && frame === shownFrame) return null;
      shownFrame = frame;
      isFresh = false;
      const isCovered = coverings.length > 0 && coverings.every(covering => covering.covers(now));
      if (!isCovered || !shown) shown = ofShow() ?? shown;
      if (!shown) return null;
      return shown.map((leds, s) => coverings[s].over(leds, now));
    },
  };
}
