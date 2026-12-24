/* Makes the pictures for the real tree while somebody writes an effect, and
 * sends them to the server (docs/contracts/code.md, "Trying code on the real tree").
 *
 * The code runs in a closed box of its own here, on the layout of the real tree,
 * which may be another one than that on the screen. Pictures are numbered from
 * the first one sent, 30 a second, and the server says which one is due on the
 * tree now. They are made a little ahead of that, so the tree shows the same
 * moment as the screen (timeline.js). Every change (another version, another
 * setting, a gap) blends in from the last picture that was sent. Where nothing may flash, an
 * effect that moves to sound is made soft here, as the player does it with those it draws.
 */
import { placesOf } from '../../../effects/engine/draw.js';
import { pictureOf } from '../../../effects/engine/flashing.js';
import { openCalming } from '../../../effects/engine/hearing/calming.js';
import { FPS, openBox } from '../../sandbox/box.js';
import { flashes, record } from '../../sandbox/recording.js';
import { openBlending, openTimeline } from './timeline.js';

const LATE = 8; // ticks of the clock (ticker.js) until the last picture is sent again
const SLOW_MS = 25; // for one picture: then there is hardly time for anything else
const GONE_MS = 10000; // without an answer from the server
const FORGOTTEN_MS = 2 * 3600e3; // without a change: somebody left the editor open
const STANDS = 2; // so many times nothing came of it before that is said

/** A clock that goes on while the page is behind another tab (ticker.js). */
function openTicker() {
  const worker = new Worker(new URL('./ticker.js', import.meta.url));
  let waiting = [];
  worker.onmessage = () => {
    const all = waiting;
    waiting = [];
    for (const go of all) go();
  };
  const tick = () => new Promise(go => waiting.push(go));
  return {
    /** Resolves after so many ticks. */
    async wait(ticks) {
      for (let i = 0; i < ticks; i++) await tick();
    },
    close: () => worker.terminate(),
  };
}

/** `requests` is connection.live and `layout` that of the real tree. `seconds()` is how far the effect
 * is on the screen, null if nothing can be said. `tell(what, message)` hears how it goes: 'on', 'broken',
 * 'flashes', 'stands' or 'slow'; `ended(why)` that it is over, unless stop() was called. */
export function openFeed({ requests, layout, seconds, mayFlash, tell, ended }) {
  const leds = layout.strings.map(s => s.points.length);
  const size = 3 * leds.reduce((a, n) => a + n, 0);
  const ticker = openTicker();
  const blending = openBlending(size);

  let version = null; // what is on the tree: { box, busy, ms, said, calm }
  let trying = null; // the box of a newer one that has to show first what it can do
  let settings = {};
  let turn = 0;
  let over = false;
  let token = null;
  let touched = performance.now(); // when somebody last changed something

  function close() {
    over = true;
    turn++;
    ticker.close();
    trying?.close();
    version?.box.close();
  }
  function finish(why) {
    if (over) return;
    close();
    if (token) requests.stop(token);
    else requests.changed();
    ended(why);
  }
  function say(what) {
    if (version.said !== what) {
      version.said = what;
      tell(what);
    }
  }

  /** Pictures of the running version, or null if it makes a mistake or does not answer in time. */
  async function draw(from, count) {
    const one = version;
    if (one.busy) return null;
    one.busy = true;
    const asked = one.box
      .frames(from, count, settings)
      .catch(() => null)
      .finally(() => {
        one.busy = false;
      });
    const made = await Promise.race([asked, ticker.wait(LATE)]);
    if (!made) return null;
    one.ms += (made.ms - one.ms) / 4;
    return one.calm && !mayFlash() ? softened(made.frames, from, one.calm) : made.frames;
  }
  /** The same pictures, number `from` the first of them, as openCalming() lets them be seen. */
  function softened(frames, from, calm) {
    const soft = new Uint8Array(frames.length);
    for (let at = 0; at < frames.length; at += size) {
      const pictures = calm(pictureOf(frames.subarray(at, at + size), leds), (from + at / size) / FPS);
      soft.set(pictures.flat(2), at);
    }
    return soft;
  }
  /** Asks the server for the tree. Resolves to how much ahead the pictures may come, or to null if it is over. */
  async function begin() {
    try {
      const begun = await requests.begin();
      token = begun.token;
      if (over) requests.stop(token);
      else if (begun.leds.join() !== leds.join()) finish('setup');
      else {
        requests.changed();
        return begun.lead_s * FPS;
      }
    } catch (e) {
      finish(e.word ?? 'gone');
    }
    return null;
  }
  async function feed() {
    const lead = await begin();
    if (lead === null) return;
    const clock = () => (performance.now() * FPS) / 1000;
    const timeline = openTimeline(lead);
    let held = 0; // how often there was nothing new to send
    let heard = performance.now(); // when the server last answered
    while (!over) {
      if (performance.now() - touched > FORGOTTEN_MS) return finish('forgotten');
      // A newer version may have begun anew on the screen already: then nothing can be said of the one here.
      const onScreen = trying ? null : seconds();
      const batch = timeline.batch(clock(), onScreen === null ? null : onScreen * FPS);
      if (batch.isJump) blending.change();
      if (batch.isTooEarly) {
        await ticker.wait(1);
        continue;
      }
      const { from, first, count } = batch;
      blending.begin(from);
      const made = await draw(first, count);
      if (over) return;
      if (!made && blending.isEmpty) {
        await ticker.wait(1);
        continue;
      }
      const pictures = blending.mix(made, from, count);
      held = made ? 0 : held + 1;
      const pace = version.ms > SLOW_MS ? 'slow' : 'on';
      say(held > STANDS ? 'stands' : pace);
      const sent = clock();
      try {
        const { due } = await requests.pictures(token, from, pictures);
        timeline.arrived(batch, due, (sent + clock()) / 2);
        heard = performance.now();
        blending.sent(pictures);
        if (!made) blending.change();
      } catch (e) {
        if (e.status && e.status !== 429) return finish(e.word);
        if (performance.now() - heard > GONE_MS) return finish('gone');
        await ticker.wait(2);
      }
    }
  }

  return {
    /** Another version that works on the screen. It has to work on this tree, too; until then the one before goes
     * on. */
    async play(text, now) {
      const thisTurn = ++turn;
      settings = now;
      touched = performance.now();
      trying?.close();
      const box = (trying = openBox(text, layout, { leds }));
      let made;
      try {
        made = await box.ready;
        await box.frames(Math.round((seconds() ?? 0) * FPS), 3, settings);
        if (!made.sound && !mayFlash() && (await flashes(await record(box, settings, { seconds: 15 }), layout)))
          throw Object.assign(new Error(), { flashing: true });
      } catch (e) {
        box.close();
        if (thisTurn !== turn) return;
        trying = null;
        return tell(e.flashing ? 'flashes' : 'broken', e.message);
      }
      if (thisTurn !== turn) return box.close();
      const before = version;
      trying = null;
      version = { box, busy: false, ms: 0, calm: made.sound ? openCalming(placesOf(layout)) : null };
      blending.change();
      before?.box.close();
      if (!before) feed();
    },
    tune(now) {
      settings = now;
      blending.change();
      touched = performance.now();
    },
    /** Somebody is at work, though nothing new runs yet. */
    touch() {
      touched = performance.now();
    },
    stop() {
      if (over) return;
      close();
      if (token) requests.stop(token);
    },
  };
}
