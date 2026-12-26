/* Plays the finished pictures of a light show on one tree. They cover the show that is on, like those of the effect
 * editor (inputs/editor-pictures.js): that one, its turns and the timetable go on below, so afterwards the tree
 * shows what it would have shown anyway. Nothing about it is kept, so after a restart that is on again, too.
 *
 * They go to the player a little ahead of their time, and to the pages that are open when they are due.
 *
 * It is dark for a moment before the first one: what was on goes away, and the show comes out of the dark.
 */
import { now } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { stringsIn } from '../inputs/editor-pictures.js';

const FPS = 30;
const AHEAD_S = 1;                       // so long before its time a picture goes to the player
const SEND_MS = 200;
const PAGE_MS = 1000 / FPS;
/** So long it is dark: the player takes a second of that for the way there. */
const DARK_S = 1.2;
const FADE_S = 1;                        // back to what is on
const SOON_S = 0.1;
/** If nothing may flash: so long the last picture stands still before it fades, for it may just have got dark. */
const CALM_S = 0.8;
const GONE_S = 0.6;                      // after a fade, until every player has made one more picture
/** Whoever begins in the middle does not fall into a bright picture. */
const RISES_S = 1;

/** So long before the first picture a show has to be told: until then nothing is left of what was there before. */
export const NEEDS_S = DARK_S + AHEAD_S + SOON_S + CALM_S + FADE_S;

/**
 * show             what is on (playback/current-show.js)
 * showPictures(), endPictures()   put pictures on the lights ahead of their time, and take them away
 * tellPages(what)  what covers the show, for the pages that are open: { parts } or { end } (inputs/picture-stream.js)
 * mayFlash(), isMeasuring(id), isCovered(), gently()   as for editor-pictures.js
 */
export function openLightShowOnTree({
  show, showPictures, endPictures, tellPages, mayFlash, isMeasuring, isCovered, gently, clock = now,
}) {
  /** What plays, or null:
   *   over(why)          tells whoever began it that it is over here
   *   pictures, first    { leds, count, rgb }, and the number of the first that is seen; null until it is known when
   *   start, next        when picture 0 for the player is due, the first of the dark, and the next one to be sent
   *   shown              the number of the last one that the pages got */
  let playing = null;
  let isHidden = false;                  // something lies over it for a moment
  let faded = 0;                         // when nothing is left of what was hidden
  let timers = [];

  const isOn = () => playing !== null && playing.pictures !== null;
  const DARK = Math.round(DARK_S * FPS);

  /** Picture `number` for the player, for each string its bytes. */
  function pictureAt(number) {
    const { pictures: { leds, rgb }, first, size } = playing, since = number - DARK;
    if (since < 0) return leds.map(count => Buffer.alloc(3 * count));
    const share = first > 0 ? Math.min(1, since / (RISES_S * FPS)) : 1;
    const strings = stringsIn(rgb, (first + since) * size, leds);
    return share < 1 ? strings.map(bytes => Buffer.from(bytes.map(value => Math.round(value * share)))) : strings;
  }
  const total = () => DARK + playing.pictures.count - playing.first;
  const dueNow = () => Math.floor((clock() - playing.start) * FPS + 1e-6);

  function send() {
    if (dueNow() >= total()) return end('over');
    const upTo = Math.min(total(), dueNow() + AHEAD_S * FPS), from = Math.max(playing.next, dueNow());
    if (upTo <= from) return;
    playing.next = upTo;
    if (isHidden) return;
    const some = Array.from({ length: upTo - from }, (_, k) => pictureAt(from + k));
    const parts = playing.pictures.leds.map((leds, i) => ({
      leds, rgb: Buffer.concat(some.map(strings => strings[i])).toString('base64'),
    }));
    showPictures({ start: playing.start, from, parts });
  }
  function tellOpenPages() {
    const number = dueNow();
    if (isHidden || number < 0 || number === playing.shown || number >= total()) return;
    playing.shown = number;
    tellPages({ parts: pictureAt(number).map(bytes => ({ rgb: bytes.toString('base64') })) });
  }

  function fade(fade_s) {
    const how = { rest_s: mayFlash() ? SOON_S : CALM_S, fade_s };
    endPictures({ start: playing.start, ...how });
    if (playing.shown !== null) tellPages({ end: how });
    playing.shown = null;
    faded = clock() + how.rest_s + fade_s + GONE_S;
  }
  function end(why, fade_s = FADE_S) {
    if (!playing) return;
    for (const timer of timers) clearInterval(timer);
    timers = [];
    const { over } = playing;
    if (isOn()) {
      if (!isHidden) fade(fade_s);
      log('the light show is over:', why);
    }
    playing = null;
    isHidden = false;
    over(why);
  }

  let before = show.get().id;
  show.onChange(() => {
    const { id, fade_s } = show.get(), isNew = id !== before;
    before = id;
    if (isNew && id === null) end('lights', fade_s);
    if (isNew && isMeasuring(id)) end('measuring', fade_s);
    if (isOn()) followMoment();
  });
  /** For a moment something else is seen, and the show goes on unseen meanwhile. */
  function followMoment() {
    if (isCovered() && !isHidden) {
      isHidden = true;
      fade(FADE_S);
    }
    if (isCovered() || !isHidden) return;
    // The player forgets what has faded away only when nothing is left of it.
    const wait_s = faded - clock();
    if (wait_s > 0) timers.push(setTimeout(() => isOn() && followMoment(), 1000 * wait_s));
    else isHidden = false;
  }

  return {
    isOn,
    end,
    /** A light show is to be played here soon: whatever somebody chooses from now on ends it. False if the tree is just
     * being measured. */
    reserve(over) {
      if (isMeasuring(show.get().id)) return false;
      end('chosen');
      playing = { over, pictures: null };
      return true;
    },
    /** The moment for the first picture that is not before this one, and in step with the frames of the lights, so that
     * every picture is shown as it is. */
    inStep(moment) {
      const base = show.start();
      return base + Math.ceil((moment - base) * FPS - 1e-6) / FPS;
    },
    /** From `moment` on (inStep) these pictures are seen, number `first` as the first one. */
    begin(pictures, { moment, first = 0 }) {
      const size = 3 * pictures.leds.reduce((sum, count) => sum + count, 0);
      Object.assign(playing, { pictures, first, size, start: moment - DARK / FPS, next: 0, shown: null });
      if (show.get().id === null) gently();
      timers = [setInterval(send, SEND_MS), setInterval(tellOpenPages, PAGE_MS)];
      followMoment();
    },
    /** Nothing may flash from now on. */
    calm() {
      if (isOn() && playing.pictures.flashes_at !== null) end('flashing');
    },
  };
}
