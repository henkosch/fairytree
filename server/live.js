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
 * For a moment something else may lie over them (moment.js). The page goes on sending and hears nothing of it.
 *
 * One page at a time for each tree: it gets a token, and nobody else can send
 * pictures in between. Whoever chooses a show or switches the lights ends it.
 */
import { randomUUID } from 'node:crypto';
import { now, sleep } from '../shared/node/clock.js';
import { flashWatcher } from '../effects/engine/flashing.js';
import { placesOf } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import { log } from '../shared/node/log.js';
import { Refused } from './http.js';
import { coloursOf, openQuickWay } from './quick-way.js';
import { openSteady } from '../shared/steady.js';

const FPS = 30;
const LEAD_S = 0.8;              // so long before its time a picture should be here
const MOST_AHEAD_S = 3;          // no picture may come earlier than this
const MOST_AT_ONCE = 30;         // pictures in one request
const SILENT_S = 3;              // without new pictures it is over
const MOST_LEFT_OUT = 300;       // so many numbers may be missing between two quick pictures, and not more
/** Whatever comes. The effect editor gives up after two hours without a change (frontend/panels/code/feed.js), and music
 * after three minutes of quiet (frontend/panels/music/band.js); but nobody ends what goes on and on. */
const LONGEST_S = 12 * 3600;
const LISTEN_MS = 500;
const FADE_S = 1;                // how long the players take to go back to the show (player/live.js)
const SOON_S = 0.1;              // from the end until they begin to fade
/** When nothing may flash, and the picture has just got dark once or twice, the fade waits: it would be
 * one flash more. */
const CALM_S = 0.8;
/** After a fade, until every player has made one more picture: dark lights get two a second. */
const GONE_S = 0.6;

/**
 * show, lights     of this tree (show.js, brightness.js)
 * layout()         as for the players
 * supervisor()     plays on the lights (keeper.js), null while nothing is played
 * isMeasuring(id)  whether a show is a pattern for measuring
 * gently()         sees to it that nobody is dazzled at night, before the tree gets bright
 * isCovered()      whether something lies over them for a moment
 * clock            so tests can bring their own
 */
export function openLive({ show, lights, layout, supervisor, isMeasuring, gently, isCovered = () => false, clock = now }) {
  /** The one who sends pictures now, or null:
   *   token, begun     who it is, and since when
   *   leds, size       of each string, and the bytes of one picture
   *   watch            looks for flashes
   *   below            the start of the show that was on then
   *   quick            for quick ones, otherwise null: { steady, way }, what makes them even (steady.js) and
   *                    shows them at once (quick-way.js)
   *   start            when picture 0 is due; undefined until the first one came
   *   next, heard      the number of the next picture, and when the last one came
   *   dimmed, flashed  numbers of pictures: the latest that comes less than a second after the tree
   *                    got dark, and the latest that counts as flashing */
  let sender = null;
  let over = {};                 // the one before: { token, why }
  let fading = { faded: 0 };     // the one before on the tree: { quick, start, end, faded: when nothing is left of it }
  let timer = null;
  let isHidden = false;          // nothing of them goes to the players
  let returning = null;          // a timer: they come back when they have faded away

  const dueAt = (start, time) => Math.floor((time - start) * FPS);
  /** Whether something is on the tree, or on its way there, that flashes. */
  const isFlashing = ({ quick, flashed, start }) => (quick ? quick.way.isFlashing() : flashed >= dueAt(start, clock()));
  /** So long the last picture has to stand still before it fades. */
  function restOf({ quick, dimmed, start }) {
    const isDim = !lights.flashing() && dimmed >= dueAt(start, clock());
    return Math.max(SOON_S, quick ? quick.way.rest_s() : isDim && CALM_S);
  }

  function end(why, fade_s = FADE_S) {
    if (!sender) return hurry(fade_s);
    const was = sender, { token, start } = was;
    sender = null;
    over = { token, why };
    clearInterval(timer);
    was.quick?.steady.close();
    if (start === undefined) return;
    fade(was, clock() + restOf(was), fade_s);
    log('no more pictures from a browser:', why);
  }
  function fade({ quick, start }, from, fade_s) {
    if (quick) supervisor()?.endReceived({ rest_s: from - clock(), fade_s });
    else supervisor()?.setLive({ start, end: from, fade_s });
    fading = { quick, start, end: from, faded: from + fade_s };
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
    if (isCovered()) hide();
    else if (isHidden) comeBack();
  });
  function hide() {
    clearTimeout(returning);
    if (isHidden) return;
    isHidden = true;
    if (sender?.start !== undefined) fade(sender, clock() + restOf(sender), FADE_S);
  }
  function comeBack() {
    clearTimeout(returning);
    // The players forget those before only when nothing is left of them.
    const wait_s = fading.faded + GONE_S - clock();
    if (wait_s > 0) {
      returning = setTimeout(comeBack, 1000 * wait_s);
      return;
    }
    isHidden = false;
    if (sender?.start !== undefined && !sender.quick) supervisor()?.setLive({ start: sender.start });
  }

  function refuseOthers(token) {
    if (token === sender?.token) return;
    throw new Refused(410, 'over', { why: token === over.token ? over.why : 'unknown' });
  }
  /** The first pictures are here: from now on they cover the show. */
  function cover(time) {
    // In step with the frames of the show, so that every picture is shown as it is.
    const base = show.start(), inStep = base + Math.ceil((time + LEAD_S - base) * FPS) / FPS;
    sender.start = sender.quick ? time : inStep;
    if (show.get().id === null) gently();
    if (!sender.quick && !isHidden) supervisor().setLive({ start: sender.start });
    log(sender.quick ? 'pictures from a browser, to music' : 'pictures from a browser');
  }
  /** Notes which of these pictures flash. Each is a list of bytes for every string. */
  function lookAt(pictures, from) {
    pictures.forEach((picture, k) => {
      const number = from + k, { flashes, score } = sender.watch(picture.map(coloursOf), number);
      if (flashes) sender.dimmed = number;
      if (score >= 1) sender.flashed = number;
    });
  }

  /** A quick picture, now. If it must not be seen that is the end: the page hears of it with its next one. */
  function showNow(colours) {
    if (isHidden) return;
    if (!sender.quick.way.show(stringsIn(colours, 0, sender.leds))) end('flashing');
  }
  /** One picture that is to be seen as soon as it is here. */
  function takeQuick(from, colours, made_s) {
    if (from > sender.next + MOST_LEFT_OUT) throw new Refused(400, 'pictures');
    if (sender.start === undefined) cover(clock());
    const mine = sender;
    // Whoever only repeats old ones has nothing more to show.
    if (mine.quick.steady.take(from, made_s, colours)) mine.heard = clock();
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
    const bytesOf = i => Buffer.concat(fresh.map(picture => picture[i])).toString('base64');
    if (!isHidden) supervisor().addPictures(from + old, leds.map((length, i) => ({ leds: length, rgb: bytesOf(i) })));
    return { due };
  }

  return {
    on: () => sender?.start !== undefined,
    /** Whether they follow music. */
    isQuick: () => sender?.start !== undefined && !!sender.quick,
    /** Somebody else decides from now on. The page hears `why` with its next pictures. */
    end,
    /** Nothing may flash from now on: that ends it, if what is on the tree or on its way there does. */
    calm() {
      if (sender && isFlashing(sender)) end('flashing');
    },
    /** A page wants to send pictures: resolves to its token. `quick`: each is to be shown at once. */
    async begin({ quick } = {}) {
      if (!supervisor()) throw new Refused(409, 'no players');
      if (sender) throw new Refused(409, 'busy');
      if (isMeasuring(show.get().id)) throw new Refused(409, 'measuring');
      hurry(FADE_S);
      const tree = layout() ?? livingRoom, leds = tree.strings.map(string => string.points.length);
      const begun = clock(), wait_s = Math.max(0, fading.faded - begun);
      const mine = {
        token: randomUUID(), begun,
        quick: quick === true ? {
          steady: openSteady({ show: showNow, clock }),
          way: openQuickWay({ layout: tree, supervisor, mayFlash: lights.flashing, clock }),
        } : null,
        leds, size: 3 * leds.reduce((sum, count) => sum + count, 0),
        watch: flashWatcher(placesOf(tree)),
        below: show.start(), start: undefined,
        next: 0, heard: begun + wait_s,
        dimmed: -Infinity, flashed: -Infinity,
      };
      sender = mine;
      timer = setInterval(listen, LISTEN_MS);
      // The one before may still be fading out.
      if (wait_s) await sleep(1000 * wait_s);
      if (sender !== mine) throw new Refused(410, 'over', { why: over.why });
      return { token: mine.token, leds, lead_s: mine.quick ? 0 : LEAD_S };
    },
    /** Pictures from number `from` on (the first is 0): r, g, b of every LED, string after string.
     * The answer says which one is `due` now. A quick one comes alone, with the moment it was `made_s` on the page's
     * clock, and is due when it is there. */
    pictures(token, from, colours, { made_s } = {}) {
      refuseOthers(token);
      const { size, quick, start } = sender, count = colours.length / size, most = quick ? 1 : MOST_AT_ONCE;
      const fits = isCount(from, 0) && isCount(count, 1) && count <= most, isMissingFirst = start === undefined && from > 0;
      if (!fits || (isMissingFirst && !quick)) throw new Refused(400, 'pictures');
      return quick ? takeQuick(from, colours, made_s) : takeAhead(from, colours, count);
    },
    stop(token) {
      if (sender && token === sender.token) leave('stopped');
      return { ok: true };
    },
    /** The players may go on under other settings (home.js), so they have to hear that this is over. */
    close() {
      end('chosen');
      clearTimeout(returning);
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
