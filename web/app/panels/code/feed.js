/* Makes the pictures for the real tree while somebody writes an effect, and
 * sends them to the server (docs/contracts/code.md, "Trying code on the real tree").
 *
 * The code runs in a closed box of its own here, on the layout of the real tree,
 * which may be another one than that on the screen. Pictures are numbered from
 * the first one sent, 30 a second, and the server says which one is due on the
 * tree now. They are made a little ahead of that, so the tree shows the same
 * moment as the screen. Every change (another version, another setting, a gap)
 * blends in from the last picture that was sent.
 */
import { placesOf } from '../../../effects/draw.js';
import { FPS, openBox } from '../../sandbox/box.js';
import { flashes, record } from '../../sandbox/recording.js';

/** Pictures in one request. */
const LEAST = 6;
const MOST = 15;
const BLEND = FPS; // pictures; slowly enough not to count as a flash
const LATE = 8; // ticks of the clock (ticker.js) until the last picture is sent again
const SLOW_MS = 25; // for one picture: then there is hardly time for anything else
const GONE_MS = 10000; // without an answer from the server
const FORGOTTEN_MS = 2 * 3600e3; // without a change: somebody left the editor open
/** In pictures: more apart than this from the screen it jumps there, less than that is left alone. */
const FAR = 10;
const NEAR = 2;

/** `requests` is connection.live and `layout` that of the real tree. `seconds()` is how far the effect
 * is on the screen, null if nothing can be said. `tell(what, message)` hears how it goes: 'on', 'broken',
 * 'flashes', 'stands' or 'slow'; `ended(why)` that it is over, unless stop() was called. */
export function openFeed({ requests, layout, seconds, mayFlash, tell, ended }) {
  const leds = layout.strings.map(s => s.points.length);
  const size = 3 * leds.reduce((a, n) => a + n, 0);
  const ticker = new Worker(new URL('./ticker.js', import.meta.url));
  let waiting = [];
  ticker.onmessage = () => {
    const all = waiting;
    waiting = [];
    for (const go of all) go();
  };
  const ticks = async n => {
    while (n--)
      await new Promise(go => {
        waiting.push(go);
      });
  };

  let version = null; // what is on the tree: { box, busy, ms, said }
  let trying = null; // the box of a newer one that has to show first what it can do
  let settings = {};
  let turn = 0;
  let over = false;
  let token = null;
  let last = null; // the last picture that was sent
  let changed = true; // whether the next one has to blend in
  let touched = performance.now(); // when somebody last changed something

  function close() {
    over = true;
    turn++;
    ticker.terminate();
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
    const made = await Promise.race([asked, ticks(LATE)]);
    if (made) one.ms += (made.ms - one.ms) / 4;
    return made?.frames ?? null;
  }
  async function feed() {
    let lead;
    let ahead = null; // the number of the picture that is due, less those of our own clock
    const clock = () => (performance.now() * FPS) / 1000;
    try {
      const begun = await requests.begin();
      token = begun.token;
      lead = begun.lead_s * FPS;
      if (over) return requests.stop(token);
      if (begun.leds.join() !== leds.join()) return finish('setup');
      requests.changed();
    } catch (e) {
      return finish(e.word ?? 'gone');
    }
    let next = 0;
    let shift = null;
    let blending = null;
    let held = 0;
    let heard = performance.now();
    while (!over) {
      if (performance.now() - touched > FORGOTTEN_MS) return finish('forgotten');
      const due = ahead === null ? -lead : clock() + ahead;
      // Too late for these: go on with ones that still arrive in time.
      if (next <= due) {
        next = Math.ceil(due) + LEAST;
        changed = true;
      }
      const from = next;
      const count = ahead === null ? MOST : Math.min(MOST, Math.floor(due + lead) - from);
      if (count < LEAST) {
        await ticks(1);
        continue;
      }

      // Picture `from` of the tree is number `from + shift` of the effect. A newer version may have begun anew on
      // the screen already.
      const s = trying ? null : seconds();
      const off = s === null ? 0 : s * FPS - due - shift;
      if (shift === null || Math.abs(off) > FAR) {
        shift = Math.round((s ?? 0) * FPS - due);
        changed = true;
      } else if (Math.abs(off) > NEAR) shift += Math.sign(off);
      if (changed) {
        blending = last && { last, from };
        changed = false;
      }

      const made = await draw(Math.max(0, from + shift), count);
      if (over) return;
      if (!made && !last) {
        await ticks(1);
        continue;
      }
      const pictures = new Uint8Array(count * size);
      for (let k = 0; k < count; k++) {
        const part = pictures.subarray(k * size, (k + 1) * size);
        const w = made && blending ? (from + k + 1 - blending.from) / BLEND : 1;
        part.set(made ? made.subarray(k * size, (k + 1) * size) : last);
        if (w < 1)
          for (let j = 0; j < size; j++) part[j] = Math.round(blending.last[j] + (part[j] - blending.last[j]) * w);
      }
      held = made ? 0 : held + 1;
      const pace = version.ms > SLOW_MS ? 'slow' : 'on';
      say(held > 2 ? 'stands' : pace);
      const sent = clock();
      try {
        const told = (await requests.pictures(token, from, pictures)).due - (sent + clock()) / 2;
        ahead = ahead === null || Math.abs(told - ahead) > FAR ? told : ahead + 0.2 * (told - ahead);
        heard = performance.now();
        next = from + count;
        last = pictures.subarray((count - 1) * size);
        if (!made) changed = true;
      } catch (e) {
        if (e.status && e.status !== 429) return finish(e.word);
        if (performance.now() - heard > GONE_MS) return finish('gone');
        await ticks(2);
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
      try {
        await box.ready;
        await box.frames(Math.round((seconds() ?? 0) * FPS), 3, settings);
        if (!mayFlash() && (await flashes(await record(box, settings, { seconds: 15 }), leds, placesOf(layout))))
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
      version = { box, busy: false, ms: 0 };
      changed = true;
      before?.box.close();
      if (!before) feed();
    },
    tune(now) {
      settings = now;
      changed = true;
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
