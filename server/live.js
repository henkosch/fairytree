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
import { now, sleep } from '../player/clock.js';
import { flashWatcher } from '../web/app/flashing.js';
import { placesOf } from '../web/effects/draw.js';
import livingRoom from '../web/trees/living_room.js';
import { log } from './log.js';

const FPS = 30;
const LEAD_S = 0.8;              // so long before its time a picture should be here
const MOST_AHEAD_S = 3, MOST_AT_ONCE = 30;       // pictures: what a page may send early, and in one request
const SILENT_S = 3;              // without new pictures it is over
const SOON_S = 0.1, FADE_S = 1;  // from the end until the players begin to fade, and how long that takes (player/live.js)

/** `players()` is the supervisor, null while nothing is played; `layout()` as for the players. */
export function openLive({ show, lights, layout, players, isMeasuring, gently }) {
  let trial = null;              // { token, leds, watch, start, next, heard }; without `start` nothing has come yet
  let over = {};                 // the one before: { token, why }
  let faded = 0;                 // when nothing is left of it on the tree

  function end(why) {
    if (!trial) return;
    const { token, start } = trial, t = now();
    trial = null; over = { token, why };
    clearInterval(timer);
    if (start === undefined) return;
    players()?.setLive({ start, end: t + SOON_S });
    faded = t + SOON_S + FADE_S;
    log('no more pictures from a browser:', why);
  }
  let timer = null;
  const listen = () => { if (now() - trial.heard > SILENT_S) end('silent'); };

  // The timetable may switch the lights off, and the scan may put up its pattern. Everything else goes on below.
  let was = show.get().id;
  show.onChange(() => {
    const { id } = show.get();
    if (id !== was && (id === null || isMeasuring(id))) end(id === null ? 'lights' : 'measuring');
    was = id;
  });
  const refused = (status, error, more) => ({ status, body: { error, ...more } });

  return {
    on: () => trial?.start !== undefined,
    /** Somebody else decides from now on. The page hears `why` with its next pictures. */
    end,
    /** Resolves to an answer: { status, body }. */
    async begin() {
      if (!players()) return refused(409, 'no players');
      if (trial) return refused(409, 'busy');
      if (isMeasuring(show.get().id)) return refused(409, 'measuring');
      const tree = layout() ?? livingRoom, wait = Math.max(0, faded - now());
      const mine = trial = { token: randomUUID(), leds: tree.strings.map(s => s.points.length), watch: flashWatcher(placesOf(tree)), next: 0, heard: now() + wait };
      timer = setInterval(listen, 500);
      // The one before may still be fading out.
      if (wait) await sleep(1000 * wait);
      return mine === trial ? { status: 200, body: { token: mine.token, leds: mine.leds, lead_s: LEAD_S } } : refused(410, 'over', { why: over.why });
    },
    /** Pictures from number `from` on (the first is 0): r, g, b of every LED, string after string. The answer says which one is `due` now. */
    pictures(token, from, colours) {
      if (!trial || token !== trial.token) return refused(410, 'over', { why: token === over.token ? over.why : 'unknown' });
      const { leds, watch } = trial, t = now(), size = 3 * leds.reduce((a, n) => a + n, 0), count = colours.length / size;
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
      let flashing = false;
      fresh.forEach((one, k) => { if (watch(one.map(rgb => Array.from({ length: rgb.length / 3 }, (_, i) => rgb.subarray(3 * i, 3 * i + 3))), from + old + k).score >= 1) flashing = true; });
      if (flashing && !lights.flashing()) { end('flashing'); return refused(403, 'flashing'); }
      trial.next = from + count; trial.heard = t;
      players().addPictures(from + old, leds.map((n, s) => ({ leds: n, rgb: Buffer.concat(fresh.map(one => one[s])).toString('base64') })));
      return { status: 200, body: { due } };
    },
    stop(token) { if (trial && token === trial.token) end('stopped'); return { status: 200, body: { ok: true } }; },
    close() { clearInterval(timer); },
  };
}
