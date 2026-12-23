/* What one string shows: a show, and for a moment the one before it, which
 * fades out. What is on stays on until the next show is ready, and also if that
 * does not work.
 *
 * Time is counted in frames since the start of the show, `fps` for each second,
 * by a clock that all strings share. That keeps them in step.
 *
 * @typedef {object} Show  what the supervisor sends
 * @property {string|null} id  null: lights off
 * @property {string} [effect]  the effect that draws it, if that is not its id
 * @property {object} [code]  the text of that effect, if somebody wrote it (own-files.js)
 * @property {object} params  its settings
 * @property {number} start  since when it plays, on our clock
 * @property {number} [fade_s]  how long the show before takes to fade into it
 */
import { openRun } from './run.js';

const FADE_S = 1;
/** Before a show is started once more whose process has ended; it doubles every time. */
const AGAIN_S = 2;
const LONGEST_AGAIN_S = 60;
const BLACK = [0, 0, 0];
const DARK = {
  closed: null,
  close() {},
  play: () => ({ ready: Promise.resolve(), at: () => [], async tune() {}, close() {} }),
};

const effectOf = ({ id, effect = id }) => effect;
/** Whether it is the same picture, only with other settings or under another name. */
function goesOn(show, next) {
  const isSameCode = next.code?.version === show.code?.version;
  return next.start === show.start && effectOf(next) === effectOf(show) && isSameCode;
}
/** Whether it takes the place of the other one where that is, without a fade. */
const takesItsPlace = (show, next) => next.start === show.start && (next.id === null) === (show.id === null);

/** `clock()` gives the seconds of our clock, `isCovered()` whether nobody sees the show just now. `events`:
 *   began(show, anew)      it is on now; `anew`: it was before, and is drawn afresh
 *   refused(error, show)   it does not work, and what was on goes on
 *   mistake(error, show)   it made one while it plays, and the last picture stays
 *   ended(error, show)     its process has ended; it is started again after a while */
export function openMixer({ string, clock, isCovered = () => false, open = openRun, events }) {
  let fps = 30;
  let tick = 0;                          // the frame being made, from the start of the show
  let on = null;                         // the show that is on, as begin() makes it
  let coming = null;                     // the one that is being prepared
  let ready = null;                      // the one that is prepared, and comes on with the next picture
  let leaving = null;                    // the one that fades out: { at(since), close(), tick, lasts }
  let shown = [];                        // the last picture
  let startingAgain = null;              // the timer for one whose process has ended
  let pause_s = AGAIN_S;

  const second = () => tick / fps;
  function catchUp() {
    tick = Math.max(0, Math.round((clock() - on.show.start) * fps));
  }

  // ------------------------------------------------------------ getting a show ready
  function begin(show, anew) {
    const run = show.id === null ? DARK : open({ effect: effectOf(show), code: show.code });
    const play = run.play({ string, fps, params: show.params, seconds: () => clock() - show.start });
    const close = () => {
      play.close();
      run.close();
    };
    return { show, run, play, anew, close };
  }
  /** Prepares a show; the newest one counts. */
  async function prepare(show, anew = false) {
    clearTimeout(startingAgain);
    coming?.close();
    coming = null;
    let next;
    try {
      next = begin(show, anew);
    } catch (e) { return events.refused(e, show); }
    coming = next;
    const mistake = await next.play.ready.then(() => null, e => e);
    if (coming !== next) return;
    coming = null;
    if (!mistake) {
      ready?.close();
      ready = next;
      return;
    }
    if (next.run.closed) startAgain(next);
    else events.refused(mistake, show);
    next.close();
  }
  /** It may have been the computer. If it is the show, the server takes it off after a while (server/keeper.js). */
  function startAgain(ended) {
    if (ended.startsAgain) return;
    ended.startsAgain = true;
    events.ended(ended.run.closed, ended.show);
    startingAgain = setTimeout(prepare, 1000 * pause_s, ended.show);
    pause_s = Math.min(LONGEST_AGAIN_S, 2 * pause_s);
  }

  // ------------------------------------------------------------ what is on
  /** Puts on what is ready. The show before begins to fade out where it is. */
  function takeOver() {
    const old = on;
    const from = second();
    const fading = leaving;
    on = ready;
    ready = null;
    leaving = null;
    pause_s = AGAIN_S;
    catchUp();
    const cut = isCovered() || (old && takesItsPlace(old.show, on.show) && !old.run.closed);
    const lasts = cut ? 0 : on.show.fade_s ?? FADE_S;
    fading?.close();
    if (old && lasts > 0 && !fading && !old.run.closed) {
      leaving = { at: since => old.play.at(from + since), close: old.close, tick, lasts };
    } else {
      // A switch in the middle of a fade: the picture of this moment fades out.
      const picture = shown;
      if (old && lasts > 0) leaving = { at: () => picture, close() {}, tick, lasts };
      old?.close();
    }
    events.began(on.show, on.anew);
  }
  /** These pixels, with what is left of the show before. */
  function withLeaving(pixels) {
    if (!leaving) return pixels;
    const since = (tick - leaving.tick) / fps;
    const w = Math.min(1, since / leaving.lasts);
    const keep = 1 - w * w * (3 - 2 * w);
    if (keep <= 0) {
      leaving.close();
      leaving = null;
      return pixels;
    }
    let old = shown;
    try {
      old = leaving.at(since);
    } catch (e) { /* the last picture has to do */ }
    return Array.from({ length: Math.max(pixels.length, old.length) }, (_, i) => {
      const colour = pixels[i] || BLACK;
      const was = old[i] || BLACK;
      return colour.map((v, c) => Math.round(v + (was[c] - v) * keep));
    });
  }

  return {
    /** Puts another show on, or goes on with this one under other settings. `anew`: the tree or the effects
     * are other ones now, so what is on has to be drawn afresh, too. */
    async show(next, { anew = false } = {}) {
      const now = coming ?? ready ?? on;
      if (now && !anew && !now.run.closed && goesOn(now.show, next)) {
        try {
          await now.play.tune(next.params);
          now.show = next;
        } catch (e) { events.refused(e, next); }
        return;
      }
      await prepare(next, anew && next === on?.show);
    },
    /** The newest show: the one that is on, or will be in a moment. */
    newest: () => (coming ?? ready ?? on)?.show ?? null,
    /** The show that is on, after putting on what has got ready. Null if there is none yet. */
    now() {
      if (ready) takeOver();
      return on?.show ?? null;
    },
    /** Whether it is dark, and will be. */
    isDark: () => on.show.id === null && !leaving,
    /** The picture that is due next: an [r, g, b] for every LED. */
    picture() {
      try {
        shown = withLeaving(on.play.at(second()));
      } catch (e) {
        if (on.run.closed) startAgain(on);
        else events.mistake(e, on.show);
      }
      return shown;
    },

    /** When that picture is due, on our clock. */
    dueAt: () => on.show.start + second(),
    /** On to the next picture. What is late already is left out and not sent in a burst; returns how many those are. */
    advance() {
      const next = Math.max(tick + 1, Math.round((clock() - on.show.start) * fps) + 1);
      const leftOut = next - tick - 1;
      tick = next;
      return leftOut;
    },
    /** After a pause: on to the picture that is due now. */
    catchUp() { if (on) catchUp(); },
    /** So many pictures a second from now on. */
    setPace(next) {
      if (next === fps) return;
      fps = next;
      leaving?.close();
      leaving = null;
      const newest = coming ?? ready ?? on;
      if (newest) prepare(newest.show, true);
    },
    close() {
      clearTimeout(startingAgain);
      for (const one of [coming, ready, on, leaving]) one?.close();
    },
  };
}
