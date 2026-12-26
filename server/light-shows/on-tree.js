/* Plays the finished pictures of a light show on one tree. They cover the show that is on, like those of the effect
 * editor (inputs/editor-pictures.js): that one, its turns and the timetable go on below, so afterwards the tree
 * shows what it would have shown anyway. Nothing about it is kept, so after a restart that is on again, too.
 *
 * They go to the player a little ahead of their time, and to the pages that are open when they are due.
 *
 * It is dark for a moment before the first one: what was on goes away, and the show comes out of the dark. Somebody may
 * go to another place in it while it plays, or let it stand still: the pictures from then on take the place of those that
 * are with the player already. Whoever only wants to see one picture of it gets that at once: what was on melts into it.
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
const SOONEST_S = 0.15;                  // until a show can be seen that begins without the dark
/** If nothing may flash: so long the last picture stands still before it fades, for it may just have got dark. */
const CALM_S = 0.8;
const GONE_S = 0.6;                      // after a fade, until every player has made one more picture
/** Whoever begins in the middle does not fall into a bright picture. */
const RISES_S = 1;
const MELTS_S = 0.4;                     // from one place to another
const QUICK_S = 2 / FPS;                 // the same while somebody moves through the show, picture after picture
/** And if nothing may flash: then not even a jump from the dark into bright light looks like it, nor many of them. */
const CALM_MELTS_S = 1.5;

/** So long before the first picture a show has to be told: until then nothing is left of what was there before. */
export const NEEDS_S = DARK_S + AHEAD_S + SOON_S + CALM_S + FADE_S;
/** And so long before it goes on from another place: the devices with the music have to hear of it, too. */
export const JUMPS_S = 0.4;
/** While somebody moves through it nobody plays music, so it may be sooner: only the lights have to hear of it. A string
 * makes each picture one picture ahead, so this leaves a slow computer 17 ms or more to bring it there; what comes later
 * than that is seen a picture later. */
export const STILL_S = 0.05;

/**
 * show             what is on (playback/current-show.js)
 * showPictures(), endPictures()   put pictures on the lights ahead of their time, and take them away
 * tellPages(what)  what covers the show, for the pages that are open: { parts } or { end } (inputs/tree-topics.js)
 * mayFlash(), isMeasuring(id), isCovered(), gently()   as for editor-pictures.js
 */
export function openLightShowOnTree({
  show, showPictures, endPictures, tellPages, mayFlash, isMeasuring, isCovered, gently, clock = now,
}) {
  /** What plays, or null:
   *   over(why)          tells whoever began it that it is over here
   *   pictures           { leds, count, rgb }; null until it is known when it begins
   *   start, next        when picture 0 for the player is due, and the next one to be sent
   *   lead               so many of them are dark, before the first one of the show
   *   stretches          what the pictures for the player are, from the one with `number` on: those of the show from
   *                      `first` on, or, if it `stands`, only that one. They melt out of `before`, the bytes of what
   *                      was seen until then, or null, within `melts` pictures from `begins` on. Before the first
   *                      stretch it is dark
   *   shown              the number of the last one that the pages got */
  let playing = null;
  let isHidden = false;                  // something lies over it for a moment
  let faded = 0;                         // when nothing is left of what was hidden
  let timers = [];

  const isOn = () => playing !== null && playing.pictures !== null;
  const DARK = Math.round(DARK_S * FPS);

  const darkness = () => playing.pictures.leds.map(count => Buffer.alloc(3 * count));
  /** With fractions: whoever moves through a show has many of these one after the other, and small steps would get lost. */
  const mixed = (from, to, share) => to.map((bytes, i) =>
    Float32Array.from(bytes, (value, k) => from[i][k] * (1 - share) + value * share));
  /** The same as bytes. */
  const rounded = strings => strings.map(values => Buffer.from(Uint8Array.from(values, Math.round)));
  const stretchAt = number => playing.stretches.findLast(one => one.number <= number) ?? null;
  /** Whether it is the same as the one before: the show stands, and nothing melts any more. */
  function isTheSame(number) {
    const stretch = stretchAt(number);
    return !!stretch?.stands && number > stretch.begins + stretch.melts;
  }
  /** Picture `number` for the player, for each string r, g, b of every LED. */
  function pictureAt(number) {
    const { pictures: { leds, count, rgb }, size } = playing, stretch = stretchAt(number);
    if (!stretch) return darkness();
    const own = Math.min(count - 1, stretch.stands ? stretch.first : stretch.first + number - stretch.number);
    const strings = stringsIn(rgb, own * size, leds);
    const since = number - stretch.begins;
    return stretch.before && since < stretch.melts ? mixed(stretch.before, strings, since / stretch.melts) : strings;
  }
  /** Whoever begins in the middle comes out of the dark; a show that is seen from its beginning says itself how it comes. */
  function beginning(first, stands) {
    const { lead } = playing;
    return { number: lead, first, stands, before: lead > 0 && first > 0 ? darkness() : null, begins: lead, melts: RISES_S * FPS };
  }
  function total() {
    const { number, first, stands } = playing.stretches.at(-1);
    return stands ? Infinity : number + playing.pictures.count - first;
  }
  const dueNow = () => Math.floor((clock() - playing.start) * FPS + 1e-6);

  function send() {
    if (dueNow() >= total()) return end('over');
    const upTo = Math.min(total(), dueNow() + AHEAD_S * FPS), from = Math.max(playing.next, dueNow());
    if (upTo <= from) return;
    playing.next = upTo;
    if (isHidden) return;
    const some = [];
    for (let number = from; number < upTo; number++) {
      const isKnown = some.length > 0 && isTheSame(number);
      some.push(isKnown ? some.at(-1) : rounded(pictureAt(number)));
    }
    const parts = playing.pictures.leds.map((leds, i) => ({
      leds, rgb: Buffer.concat(some.map(strings => strings[i])).toString('base64'),
    }));
    showPictures({ start: playing.start, from, parts });
  }
  function tellOpenPages() {
    const number = dueNow();
    if (isHidden || number < 0 || number === playing.shown || number >= total()) return;
    playing.shown = number;
    tellPages({ parts: rounded(pictureAt(number)).map(bytes => ({ rgb: bytes.toString('base64') })) });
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
    /** The next moment at which a show can be seen that begins without the dark: of an earlier one nothing is left then. */
    soonest: () => Math.max(clock() + SOONEST_S, faded),
    /** From `moment` on (inStep) these pictures are seen, number `first` as the first one, after a while of dark. If it
     * `stands` still there, there is no dark, and the player has what was on melt into that picture. */
    begin(pictures, { moment, first = 0, stands = false }) {
      const size = 3 * pictures.leds.reduce((sum, count) => sum + count, 0), lead = stands ? 0 : DARK;
      Object.assign(playing, { pictures, size, lead, start: moment - lead / FPS, next: 0, shown: null });
      playing.stretches = [beginning(first, stands)];
      if (show.get().id === null) gently();
      timers = [setInterval(send, SEND_MS), setInterval(tellOpenPages, PAGE_MS)];
      followMoment();
      if (stands) send();
    },
    /** From `moment` on it goes on with picture `first`, or stands still there. Returns that moment as it is for the
     * lights: a show that has not begun yet begins there. `isQuick`: somebody moves through it, and there is more to come. */
    goTo({ moment, first, stands = false, isQuick = false }) {
      const { start, lead, stretches } = playing, number = Math.max(lead, Math.ceil((moment - start) * FPS - 1e-6));
      if (number === lead) {
        playing.stretches = [beginning(first, stands)];
      } else {
        const usual_s = isQuick ? QUICK_S : MELTS_S, melts = (mayFlash() ? usual_s : CALM_MELTS_S) * FPS;
        // Whoever moves through it has waited long enough: the very first picture is already on the way to the new place.
        const begins = isQuick ? number - 1 : number;
        // Of what is over by now nobody needs anything; `before` holds what is still to be seen of it.
        const kept = stretches.filter((one, i) => one.number < number && !(stretches[i + 1]?.number <= dueNow()));
        playing.stretches = [...kept, { number, first, stands, before: pictureAt(begins), begins, melts }];
      }
      playing.next = Math.min(playing.next, number);
      send();
      return start + number / FPS;
    },
    /** Nothing may flash from now on. */
    calm() {
      if (isOn() && playing.pictures.flashes_at !== null) end('flashing');
    },
  };
}
