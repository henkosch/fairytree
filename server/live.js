/* Somebody writes an effect in the browser and tries it on the real tree. The
 * code never comes here: it runs in the closed box of their page, and the page
 * sends the finished pictures, nothing but colours. They cover the show for as
 * long as they come. The show, its turns and the timetable go on below, so
 * afterwards the tree shows what it would have shown anyway.
 *
 * One page at a time for each tree: it gets a token, and nobody else can send
 * pictures in between. Whoever chooses a show or switches the lights ends it.
 */
import { randomUUID } from 'node:crypto';
import { now, sleep } from '../common/clock.js';
import { flashWatcher } from '../web/shared/flashing.js';
import { placesOf } from '../web/effects/draw.js';
import livingRoom from '../web/trees/living_room.js';
import { log } from '../common/log.js';

const FPS = 30;
const LEAD_S = 0.8;              // so long before its time a picture should be here
const MOST_AHEAD_S = 3, MOST_AT_ONCE = 30;       // pictures: what a page may send early, and in one request
const SILENT_S = 3;              // without new pictures it is over
const LONGEST_S = 12 * 3600;     // whatever comes: our own page gives up much sooner (feed.js)
const SOON_S = 0.1, FADE_S = 1;  // from the end until the players begin to fade, and how long that takes (player/live.js)

/** When nothing may flash, and the picture has just got dark once or twice, the fade waits: it would be one flash more. */
const CALM_S = 0.8;

/** `players()` is the supervisor, null while nothing is played; `layout()` as for the players.
 * `clock` so tests can bring their own. */
export function openLive({ show, lights, layout, players, isMeasuring, gently, clock = now }) {
  /** { token, leds, watch, begun, below, start, next, heard, dimmed, flashed }; without `start` nothing has come yet. `below` is
   * the start of the show that was on then. The last two are numbers: of the latest picture that comes less than a
   * second after the tree got dark, and of the latest that counts as flashing. */
  let trial = null;
  let over = {};                 // the one before: { token, why }
  let fading = { faded: 0 };     // the one before on the tree: { start, end, faded }, and `faded` is when nothing is left of it

  function end(why, fade_s = FADE_S) {
    if (!trial) return hurry(fade_s);
    const { token, start, dimmed } = trial, t = clock();
    trial = null; over = { token, why };
    clearInterval(timer);
    if (start === undefined) return;
    const rest = !lights.flashing() && dimmed >= dueAt(start, t) ? CALM_S : SOON_S;
    fade(start, t + rest, fade_s);
    log('no more pictures from a browser:', why);
  }
  function fade(start, end, fade_s) {
    players()?.setLive({ start, end, fade_s });
    fading = { start, end, faded: end + fade_s };
  }
  /** What still fades away softly is in somebody's way now. */
  function hurry(fade_s) {
    const { start, end, faded } = fading, from = Math.max(end, clock() + SOON_S);
    if (faded > from + fade_s) fade(start, from, fade_s);
  }
  const dueAt = (start, t) => Math.floor((t - start) * FPS);
  let timer = null;
  /** The page is gone, or has had enough. If the show below has changed meanwhile, that is only seen now, and as softly as it was meant. */
  const leave = why => end(why, show.start() === trial.below ? FADE_S : show.get().fade_s);
  function listen() {
    if (clock() - trial.begun > LONGEST_S) leave('long');
    else if (clock() - trial.heard > SILENT_S) leave('silent');
  }

  // The timetable may switch the lights off, and the scan may put up its pattern. Everything else goes on below.
  let was = show.get().id;
  show.onChange(() => {
    const { id } = show.get();
    if (id !== was && (id === null || isMeasuring(id))) end(id === null ? 'lights' : 'measuring', show.get().fade_s);
    was = id;
  });
  const refused = (status, error, more) => ({ status, body: { error, ...more } });

  return {
    on: () => trial?.start !== undefined,
    /** Somebody else decides from now on. The page hears `why` with its next pictures. */
    end,
    /** Nothing may flash from now on: that ends it, if what is on the tree or on its way there does. */
    calm() { if (trial && trial.flashed >= dueAt(trial.start, clock())) end('flashing'); },
    /** Resolves to an answer: { status, body }. */
    async begin() {
      if (!players()) return refused(409, 'no players');
      if (trial) return refused(409, 'busy');
      if (isMeasuring(show.get().id)) return refused(409, 'measuring');
      hurry(FADE_S);
      const tree = layout() ?? livingRoom, wait = Math.max(0, fading.faded - clock());
      const mine = trial = { token: randomUUID(), leds: tree.strings.map(s => s.points.length), watch: flashWatcher(placesOf(tree)), begun: clock(), below: show.start(), next: 0, heard: clock() + wait, dimmed: -1, flashed: -1 };
      timer = setInterval(listen, 500);
      // The one before may still be fading out.
      if (wait) await sleep(1000 * wait);
      return mine === trial ? { status: 200, body: { token: mine.token, leds: mine.leds, lead_s: LEAD_S } } : refused(410, 'over', { why: over.why });
    },
    /** Pictures from number `from` on (the first is 0): r, g, b of every LED, string after string. The answer says which one is `due` now. */
    pictures(token, from, colours) {
      if (!trial || token !== trial.token) return refused(410, 'over', { why: token === over.token ? over.why : 'unknown' });
      const { leds, watch } = trial, t = clock(), size = 3 * leds.reduce((a, n) => a + n, 0), count = colours.length / size;
      if (!Number.isInteger(from) || from < 0 || !Number.isInteger(count) || count < 1 || count > MOST_AT_ONCE || (trial.start === undefined && from)) return refused(400, 'pictures');
      if (trial.start === undefined) {
        // In step with the frames of the show, so that every picture is shown as it is.
        const base = show.start();
        trial.start = base + Math.ceil((t + LEAD_S - base) * FPS) / FPS;
        if (show.get().id === null) gently();
        players().setLive({ start: trial.start });
        log('pictures from a browser');
      }
      const due = (t - trial.start) * FPS;
      if (from + count > due + MOST_AHEAD_S * FPS) return refused(429, 'too early', { due });
      // Left out is what came twice, because an answer got lost on the way, and what is late already: nobody
      // will see it, and a slow rise of which only the end is seen is a flash.
      const old = Math.max(0, trial.next - from, Math.floor(due) - from);
      if (old >= count) return { status: 200, body: { due } };
      const picture = k => { let at = k * size; return leds.map(n => { const one = colours.subarray(at, at + 3 * n); at += 3 * n; return one; }); };
      const fresh = Array.from({ length: count - old }, (_, k) => picture(old + k));
      fresh.forEach((one, k) => {
        const number = from + old + k, { flashes, score } = watch(one.map(rgb => Array.from({ length: rgb.length / 3 }, (_, i) => rgb.subarray(3 * i, 3 * i + 3))), number);
        if (flashes) trial.dimmed = number;
        if (score >= 1) trial.flashed = number;
      });
      if (trial.flashed >= from + old && !lights.flashing()) { end('flashing'); return refused(403, 'flashing'); }
      trial.next = from + count; trial.heard = t;
      players().addPictures(from + old, leds.map((n, s) => ({ leds: n, rgb: Buffer.concat(fresh.map(one => one[s])).toString('base64') })));
      return { status: 200, body: { due } };
    },
    stop(token) { if (trial && token === trial.token) leave('stopped'); return { status: 200, body: { ok: true } }; },
    close() { clearInterval(timer); },
  };
}
