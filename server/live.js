/* Somebody writes an effect in the browser and tries it on the real tree. The
 * code never comes here: it runs in the closed box of their page, and the page
 * sends the finished pictures, nothing but colours. They cover the show for as
 * long as they come. The show, its turns and the timetable go on below, so
 * afterwards the tree shows what it would have shown anyway.
 *
 * Pictures that follow music come the same way, but `quick`: one at a time, and each
 * is shown as soon as it is here, or as soon as it is even (steady.js). The others come
 * ahead of their time, which makes them steady, but a beat would be late.
 *
 * One page at a time for each tree: it gets a token, and nobody else can send
 * pictures in between. Whoever chooses a show or switches the lights ends it.
 */
import { randomUUID } from 'node:crypto';
import { now, sleep } from '../common/clock.js';
import { openCalming } from '../web/music/calming.js';
import { flashWatcher } from '../web/shared/flashing.js';
import { placesOf } from '../web/effects/draw.js';
import livingRoom from '../web/trees/living_room.js';
import { log } from '../common/log.js';
import { Refused } from './http.js';
import { openSteady } from './steady.js';

const FPS = 30;
const LEAD_S = 0.8;              // so long before its time a picture should be here
const MOST_AHEAD_S = 3;          // no picture may come earlier than this
const MOST_AT_ONCE = 30;         // pictures in one request
const SILENT_S = 3;              // without new pictures it is over
const MOST_LEFT_OUT = 300;       // so many numbers may be missing between two quick pictures, and not more
/** Whatever comes. The effect editor gives up after two hours without a change (web/app/panels/code/feed.js), and music
 * after three minutes of quiet (web/app/panels/music/band.js); but nobody ends what goes on and on. */
const LONGEST_S = 12 * 3600;
const LISTEN_MS = 500;
const FADE_S = 1;                // how long the players take to go back to the show (player/live.js)
const SOON_S = 0.1;              // from the end until they begin to fade
/** When nothing may flash, and the picture has just got dark once or twice, the fade waits: it would be
 * one flash more. */
const CALM_S = 0.8;

/**
 * show, lights     of this tree (show.js, brightness.js)
 * layout()         as for the players
 * supervisor()     plays on the lights (keeper.js), null while nothing is played
 * isMeasuring(id)  whether a show is a pattern for measuring
 * gently()         sees to it that nobody is dazzled at night, before the tree gets bright
 * clock            so tests can bring their own
 */
export function openLive({ show, lights, layout, supervisor, isMeasuring, gently, clock = now }) {
  /** The one who sends pictures now, or null:
   *   token, begun     who it is, and since when
   *   leds, size       of each string, and the bytes of one picture
   *   watch            looks for flashes
   *   below            the start of the show that was on then
   *   steady           for quick ones, each of which is shown at once: makes them even. Otherwise null
   *   seen, calm       for quick ones: the last that was shown, and what makes them soft while nothing may flash
   *   start            when picture 0 is due; undefined until the first one came
   *   next, heard      the number of the next picture, and when the last one came
   *   dimmed, flashed  numbers of pictures: the latest that comes less than a second after the tree
   *                    got dark, and the latest that counts as flashing */
  let sender = null;
  let over = {};                 // the one before: { token, why }
  let fading = { faded: 0 };     // the one before on the tree: { steady, start, end, faded: when nothing is left of it }
  let timer = null;

  const dueAt = (start, time) => Math.floor((time - start) * FPS);
  /** Whether a picture with that number is on its way to the tree, or if it came at once, was there just now. */
  const matters = (number, { start, steady }) => number >= dueAt(start, clock()) - (steady ? FPS : 0);

  function end(why, fade_s = FADE_S) {
    if (!sender) return hurry(fade_s);
    const was = sender, { token, start, dimmed } = was;
    sender = null;
    over = { token, why };
    clearInterval(timer);
    was.steady?.close();
    if (start === undefined) return;
    const rest_s = !lights.flashing() && matters(dimmed, was) ? CALM_S : SOON_S;
    fade(was, clock() + rest_s, fade_s);
    log('no more pictures from a browser:', why);
  }
  function fade({ steady, start }, from, fade_s) {
    if (steady) supervisor()?.endReceived({ rest_s: from - clock(), fade_s });
    else supervisor()?.setLive({ start, end: from, fade_s });
    fading = { steady, start, end: from, faded: from + fade_s };
  }
  /** What still fades away softly is in somebody's way now. */
  function hurry(fade_s) {
    const from = Math.max(fading.end, clock() + SOON_S);
    if (fading.faded > from + fade_s) fade(fading, from, fade_s);
  }
  /** The page is gone, or has had enough. If the show below has changed meanwhile, that is only
   * seen now, and as softly as it was meant. */
  const leave = why => end(why, show.start() === sender.below ? FADE_S : show.get().fade_s);
  function listen() {
    if (clock() - sender.begun > LONGEST_S) leave('long');
    else if (clock() - sender.heard > SILENT_S) leave('silent');
  }

  // The timetable may switch the lights off, and the scan may put up its pattern. Everything else goes on below.
  let before = show.get().id;
  show.onChange(() => {
    const { id, fade_s } = show.get(), isNew = id !== before;
    before = id;
    if (isNew && id === null) end('lights', fade_s);
    if (isNew && isMeasuring(id)) end('measuring', fade_s);
  });

  function refuseOthers(token) {
    if (token === sender?.token) return;
    throw new Refused(410, 'over', { why: token === over.token ? over.why : 'unknown' });
  }
  /** The first pictures are here: from now on they cover the show. */
  function cover(time) {
    // In step with the frames of the show, so that every picture is shown as it is.
    const base = show.start(), inStep = base + Math.ceil((time + LEAD_S - base) * FPS) / FPS;
    sender.start = sender.steady ? time : inStep;
    if (show.get().id === null) gently();
    if (!sender.steady) supervisor().setLive({ start: sender.start });
    log(sender.steady ? 'pictures from a browser, to music' : 'pictures from a browser');
  }
  /** Notes which of these pictures flash. Each is a list of bytes for every string. */
  function lookAt(pictures, from) {
    pictures.forEach((picture, k) => {
      const number = from + k, { flashes, score } = sender.watch(picture.map(coloursOf), number);
      if (flashes) sender.dimmed = number;
      if (score >= 1) sender.flashed = number;
    });
  }

  /** Hands these pictures to the players, by `send(parts)`: for each string its LEDs and the bytes for them. */
  function handOn(pictures, send) {
    const bytesOf = s => Buffer.concat(pictures.map(picture => picture[s])).toString('base64');
    send(sender.leds.map((leds, s) => ({ leds, rgb: bytesOf(s) })));
  }
  /** So soft that it does not flash. That is done here and not in the page: some may be lost on the way, and what
   * comes after them would be a flash although none was made. */
  function calmed(picture, time) {
    sender.calm ??= openCalming(sender.places, sender.seen);
    return sender.calm(picture.map(coloursOf), time).map(string => Buffer.from(string.flat()));
  }
  /** A quick picture, now. */
  function showNow(colours) {
    const time = clock(), number = (time - sender.start) * FPS, asItCame = stringsIn(colours, 0, sender.leds);
    if (lights.flashing()) sender.calm = null;
    const picture = lights.flashing() ? asItCame : calmed(asItCame, time);
    lookAt([picture], number);
    // It is made so that this never happens. If it does, the page hears of it with its next one.
    if (sender.flashed >= number && !lights.flashing()) {
      end('flashing');
      return;
    }
    sender.seen = picture.map(coloursOf);
    handOn([picture], parts => supervisor().receive(parts.map(({ rgb }) => ({ rgb, eased: true }))));
  }
  /** One picture that is to be seen as soon as it is here. */
  function takeQuick(from, colours, made_s) {
    if (from > sender.next + MOST_LEFT_OUT) throw new Refused(400, 'pictures');
    if (sender.start === undefined) cover(clock());
    const mine = sender;
    // Whoever only repeats old ones has nothing more to show.
    if (mine.steady.take(from, made_s, colours)) mine.heard = clock();
    mine.next = Math.max(mine.next, from + 1);
    return { due: from };
  }
  /** Some that come ahead of their time. */
  function takeAhead(from, colours, count) {
    const time = clock(), { size, leds } = sender;
    if (sender.start === undefined) cover(time);
    const due = (time - sender.start) * FPS;
    if (from + count > due + MOST_AHEAD_S * FPS) throw new Refused(429, 'too early', { due });

    // Left out is what came twice, because an answer got lost on the way, and what is late already: nobody
    // will see it, and a slow rise of which only the end is seen is a flash.
    const old = Math.max(0, sender.next - from, Math.floor(due) - from);
    if (old >= count) return { due };
    const fresh = Array.from({ length: count - old }, (_, k) => stringsIn(colours, (old + k) * size, leds));
    lookAt(fresh, from + old);
    if (sender.flashed >= from + old && !lights.flashing()) {
      end('flashing');
      throw new Refused(403, 'flashing');
    }
    sender.next = from + count;
    sender.heard = time;
    handOn(fresh, parts => supervisor().addPictures(from + old, parts));
    return { due };
  }

  return {
    on: () => sender?.start !== undefined,
    /** Whether they follow music. */
    isQuick: () => sender?.start !== undefined && !!sender.steady,
    /** Somebody else decides from now on. The page hears `why` with its next pictures. */
    end,
    /** Nothing may flash from now on: that ends it, if what is on the tree or on its way there does. */
    calm() {
      if (sender && matters(sender.flashed, sender)) end('flashing');
    },
    /** A page wants to send pictures: resolves to its token. `quick`: each is to be shown at once. */
    async begin({ quick } = {}) {
      if (!supervisor()) throw new Refused(409, 'no players');
      if (sender) throw new Refused(409, 'busy');
      if (isMeasuring(show.get().id)) throw new Refused(409, 'measuring');
      hurry(FADE_S);
      const tree = layout() ?? livingRoom, leds = tree.strings.map(string => string.points.length);
      const begun = clock(), wait_s = Math.max(0, fading.faded - begun);
      const places = placesOf(tree);
      const mine = {
        token: randomUUID(), begun,
        steady: quick === true ? openSteady({ show: showNow, clock }) : null,
        leds, size: 3 * leds.reduce((sum, count) => sum + count, 0),
        places, watch: flashWatcher(places), seen: undefined, calm: null,
        below: show.start(), start: undefined,
        next: 0, heard: begun + wait_s,
        dimmed: -Infinity, flashed: -Infinity,
      };
      sender = mine;
      timer = setInterval(listen, LISTEN_MS);
      // The one before may still be fading out.
      if (wait_s) await sleep(1000 * wait_s);
      if (sender !== mine) throw new Refused(410, 'over', { why: over.why });
      return { token: mine.token, leds, lead_s: mine.steady ? 0 : LEAD_S };
    },
    /** Pictures from number `from` on (the first is 0): r, g, b of every LED, string after string.
     * The answer says which one is `due` now. A quick one comes alone, with the moment it was `made_s` on the page's
     * clock, and is due when it is there. */
    pictures(token, from, colours, { made_s } = {}) {
      refuseOthers(token);
      const { size, steady, start } = sender, count = colours.length / size, most = steady ? 1 : MOST_AT_ONCE;
      const fits = isCount(from, 0) && isCount(count, 1) && count <= most, isMissingFirst = start === undefined && from > 0;
      if (!fits || (isMissingFirst && !steady)) throw new Refused(400, 'pictures');
      return steady ? takeQuick(from, colours, made_s) : takeAhead(from, colours, count);
    },
    stop(token) {
      if (sender && token === sender.token) leave('stopped');
      return { ok: true };
    },
    close() {
      clearInterval(timer);
      sender?.steady?.close();
    },
  };
}

const isCount = (value, least) => Number.isInteger(value) && value >= least;
/** One picture, cut into its strings. */
export function stringsIn(colours, start, leds) {
  let at = start;
  return leds.map(count => {
    const string = colours.subarray(at, at + 3 * count);
    at += 3 * count;
    return string;
  });
}
/** Bytes as a list of [r, g, b]. */
const coloursOf = rgb => Array.from({ length: rgb.length / 3 }, (_, i) => rgb.subarray(3 * i, 3 * i + 3));
