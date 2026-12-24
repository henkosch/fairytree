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
 * @property {object} [code]  the text of that effect, if somebody wrote it (server/shows/own-effect-files.js)
 * @property {object} params  its settings
 * @property {number} start  since when it plays, on our clock
 * @property {{ id: string|null }} [covers]  it is there for a moment only, over this one (server/playback/moment.js)
 * @property {number} [fade_s]  how long the show before takes to fade into it
 * @property {boolean} [mayFlash]  whether anything may
 * @property {number} [blend_s]  how long other settings of the same show take to blend in; without it they are
 *   there at once
 */
import { same } from '../../effects/engine/catalogue/settings.js';
import { openHeard } from '../../effects/engine/hearing/heard.js';
import { openEffectRun } from '../drawing/effect-run.js';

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

/** `clock()` gives the seconds of our clock, `isCovered()` whether nobody sees the show just now, and `heard` is what a
 * microphone hears (effects/engine/hearing/heard.js). `events`:
 *   began(show, anew)      it is on now; `anew`: it was before, and is drawn afresh
 *   refused(error, show)   it does not work, and what was on goes on
 *   mistake(error, show)   it made one while it plays, and the last picture stays
 *   ended(error, show)     its process has ended; it is started again after a while */
export function openMixer({ string, clock, isCovered = () => false, heard = openHeard(), open = openEffectRun, events }) {
  let fps = 30;
  let tick = 0;                          // the frame being made, from the start of the show
  let on = null;                         // the show that is on, as begin() makes it
  let coming = null;                     // the one that is being prepared
  let ready = null;                      // the one that is prepared, and comes on with the next picture
  let leaving = null;                    // the one that fades out: { at(since), close(), began, lasts }
  let tuned = null;                      // the newest settings, until those before have blended in: a Show
  let tuning = null;                     // the show with the settings that its run is just taking over
  let blended = -Infinity;               // when they have, on our clock
  let shown = [];                        // the last picture
  let waiting = null;                    // one whose process has ended, until it is started again: { show, timer }
  let pause_s = AGAIN_S;

  const second = () => tick / fps;
  function catchUp() {
    tick = Math.max(0, Math.round((clock() - on.show.start) * fps));
  }

  /** What is on, or will be in a moment. */
  const latest = () => coming ?? ready ?? on;
  /** The show that somebody wanted last, also while it waits for its next try. */
  const newest = () => tuned ?? tuning ?? waiting?.show ?? latest()?.show ?? null;

  // ------------------------------------------------------------ getting a show ready
  const runOf = show => (show.id === null ? DARK : open({ effect: effectOf(show), code: show.code }));
  /** `shared` is the run of the show that is on, if it only gets other settings: it still belongs to that one. */
  function begin(show, anew, shared) {
    const run = shared ?? runOf(show);
    const { params, start } = show;
    const made = { show, run, play: null, anew, isGuest: shared !== null, close };
    const mayFlash = () => made.show.mayFlash !== false;
    made.play = run.play({ string, fps, params, start, seconds: () => clock() - start, heard, mayFlash });
    function close() {
      made.play.close();
      if (!made.isGuest) run.close();
    }
    return made;
  }
  /** Prepares a show; the last one that is asked for counts. */
  async function prepare(show, { anew = false, shared = null } = {}) {
    tuned = null;
    tuning = null;
    const interrupted = waiting?.show;
    clearTimeout(waiting?.timer);
    waiting = null;
    coming?.close();
    coming = null;
    let next;
    try {
      next = begin(show, anew, shared);
    } catch (e) { return refuse(e, show, interrupted); }
    coming = next;
    const mistake = await next.play.ready.then(() => null, e => e);
    if (coming !== next) return;
    coming = null;
    if (!mistake) {
      ready?.close();
      ready = next;
      return;
    }
    if (next.run.closed) startAgain(next.isGuest ? on : next);
    else refuse(mistake, show, interrupted);
    next.close();
  }
  /** What was there goes on, also one that was waiting to be started again. */
  function refuse(mistake, show, interrupted) {
    events.refused(mistake, show);
    if (interrupted) prepareLater(interrupted);
  }
  /** It may have been the computer. If it is the show, the server takes it off after a while
   * (supervisor/string-process.js). */
  function startAgain(ended) {
    if (ended.startsAgain) return;
    ended.startsAgain = true;
    events.ended(ended.run.closed, ended.show);
    prepareLater(ended.show);
  }
  function prepareLater(show) {
    waiting = { show, timer: setTimeout(() => prepare(newest()), 1000 * pause_s) };
    pause_s = Math.min(LONGEST_AGAIN_S, 2 * pause_s);
  }

  /** Gives a show other settings where it is. Meanwhile it may be drawn afresh, and then this one is out of use. */
  async function tune(present, next) {
    tuned = null;
    tuning = next;
    let mistake = null;
    try {
      await present.play.tune(next.params);
      present.show = next;
    } catch (e) { mistake = e; }
    if (tuning === next) tuning = null;
    if (mistake && present === latest()) events.refused(mistake, next);
  }
  /** Other settings that blend in: one change after the other, however fast they come. */
  function blendInTuned() {
    if (!tuned || !on || coming || ready || clock() < blended) return;
    const isOn = goesOn(on.show, tuned) && !on.run.closed;
    prepare(tuned, { shared: isOn ? on.run : null });
  }

  // ------------------------------------------------------------ what is on
  /** Puts on what is ready, and says what becomes of the show before. */
  function takeOver() {
    const old = on;
    const oldSecond = second();
    on = ready;
    ready = null;
    pause_s = AGAIN_S;
    const isTuned = on.isGuest;
    if (isTuned) {
      old.isGuest = true;
      on.isGuest = false;
    } else catchUp();
    if (old) replace(old, oldSecond);
    if (!isTuned) events.began(on.show, on.anew);
  }
  function replace(old, oldSecond) {
    const { fade_s = FADE_S, blend_s } = on.show;
    // From dark to dark there is nothing to fade: the lights would be switched on for that.
    const isDarkAsBefore = !leaving && old.show.id === null && on.show.id === null;
    if (isCovered() || isDarkAsBefore) replaceUnseen(old);
    else if (old.run.closed || !takesItsPlace(old.show, on.show)) fadeOut(old, oldSecond, fade_s);
    else if (blend_s) {
      fadeOut(old, oldSecond, blend_s);
      blended = clock() + blend_s;
    }
    // What may still be fading out goes on doing so: this is no change that anybody should see.
    else old.close();
  }
  function replaceUnseen(old) {
    endFade();
    old.close();
  }
  /** The show before goes on where it is, and gets darker. In the middle of another fade, or if its process has
   * ended, it is the last picture that does. */
  function fadeOut(old, oldSecond, lasts) {
    const picture = shown;
    const isStill = leaving || old.run.closed;
    endFade();
    if (isStill || lasts <= 0) old.close();
    if (lasts <= 0) return;
    const began = second();
    if (isStill) leaving = { at: () => picture, close() {}, began, lasts };
    else leaving = { at: since => old.play.at(oldSecond + since), close: old.close, began, lasts };
  }
  function endFade() {
    leaving?.close();
    leaving = null;
  }
  /** These pixels, with what is left of the show before. */
  function withLeaving(pixels) {
    if (!leaving) return pixels;
    const since = second() - leaving.began;
    const w = Math.min(1, since / leaving.lasts);
    const keep = 1 - w * w * (3 - 2 * w);
    if (keep <= 0) {
      endFade();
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
      const present = latest();
      if (present && !anew && !present.run.closed && goesOn(present.show, next)) {
        if (next.blend_s) {
          tuned = same(present.show.params, next.params) ? null : next;
          if (!tuned) present.show = next;
          return;
        }
        await tune(present, next);
        return;
      }
      await prepare(next, { anew: anew && next === on?.show });
    },
    newest,
    /** Puts on what has got ready, if something has. Between two pictures, so nothing changes in the middle of one. */
    putOnWhatIsReady() {
      if (ready) takeOver();
      blendInTuned();
    },
    /** The show that is on, or null. */
    onNow: () => on?.show ?? null,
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
      if (on) catchUp();
      const show = newest();
      if (show) prepare(show, { anew: true });
    },
    close() {
      clearTimeout(waiting?.timer);
      for (const one of [coming, ready, on, leaving]) one?.close();
    },
  };
}
