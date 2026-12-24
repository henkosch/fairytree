/* Plays a run that answers in its own time (effect-run.js), without a gap: its pictures
 * are asked for about a second before they are due. A string needs one 30 times
 * a second, whatever the other process and the computer are doing meanwhile.
 *
 * Pictures have numbers, `fps` of them for each second of the show, and the
 * clock alone says which one is due. When that is late the last one stays, and
 * no older one ever follows a newer.
 *
 *        shown   due             inTime()           next
 *   ------|-------|=================|=================|- - - - - - - - ->  numbers
 *                 |  in `pictures`, a second at most  |  asked for next, some together
 *
 * - All is well: `next` runs a second ahead of `due`, and rests there.
 * - It is too slow: `due` comes near `next`. What cannot be here before it is due
 *   is left out: it goes on at inTime(), which is `due` and as many pictures as
 *   pass while the answer is made (`each_ms` for one).
 * - Other settings (`tuned`): the first pictures with them are asked for from
 *   inTime() on. They take the place of all that were there from that number on.
 *   Until then, and if they are a mistake, the ones before are shown.
 * - A mistake somewhere among several: they are asked for once more, one by one up
 *   to the number `singly`. The one with the mistake says so when it is due.
 * - An effect that moves to sound gets the made-up rhythm this way. What a microphone
 *   hears nobody knows ahead, so then each picture is asked for when it is due (on-demand.js).
 *   Its pictures are those of the whole tree: where nothing may flash they are made soft, and that
 *   takes all of them (to-sound.js).
 */
import { pictureOf } from '../../effects/engine/flashing.js';
import { openOnDemand } from '../../effects/engine/hearing/on-demand.js';
import { sleep } from '../../shared/node/clock.js';
import { openToSound } from './built-in-effects.js';

const AHEAD_S = 1;
const REST_MS = 50;                      // between two looks whether there is something to do
/** Pictures are asked for together, as many as take so long: what is tuned has to wait for that. */
const TOGETHER_MS = 50;
const MOST_TOGETHER = 10;
/** Before anything is shown there should be so many, or as many as come in this time. */
const PREPARED_S = 0.3;
const PREPARING_MS = 1000;

/** Returns a play (effect-run.js). `seconds()` says for how long the show has been on, and the rest is there. */
export function playPrefetched(run, { string, fps, params, seconds, start, heard, mayFlash }) {
  const pictures = new Map();            // number -> the bytes of a picture, or the mistake made instead of it
  let next = 0;                          // the number of the next one to ask for
  let singly = 0;                        // up to this number they are asked for one by one, to find a mistake
  let each_ms = TOGETHER_MS;             // how long one takes, with the way there and back
  let tuned = null;                      // settings that have not proved themselves yet: { params, resolve, reject }
  let last = { number: -1, picture: new Uint8Array(0) };
  let closed = false;
  let isPrepared = false;                // it has begun
  let toSound = null;                    // for an effect that moves to sound (to-sound.js)

  const due = () => Math.floor(seconds() * fps);
  const together = () => (next < singly ? 1 : Math.min(MOST_TOGETHER, Math.max(1, Math.floor(TOGETHER_MS / each_ms))));

  async function ask(from, count, settings) {
    const began = performance.now();
    try {
      const { frames } = await run.frames(from, count, settings, { fps, ...(!toSound && { string }) });
      const size = frames.length / count;
      return Array.from({ length: count }, (_, k) => frames.subarray(k * size, (k + 1) * size));
    } finally {
      each_ms = (each_ms + (performance.now() - began) / count) / 2;
    }
  }
  /** What is due before the answer can be here would be for nothing. */
  const inTime = count => due() + Math.ceil(count * each_ms / 1000 * fps);
  /** From here on nothing is left of what was made before. */
  function put(from, some) {
    for (const number of pictures.keys()) if (number >= from || number < due() - fps) pictures.delete(number);
    some.forEach((one, k) => pictures.set(from + k, one));
    next = from + some.length;
  }
  async function askForSome() {
    const count = together();
    next = Math.max(next, inTime(count));
    const from = next;
    try {
      put(from, await ask(from, count, params));
    } catch (mistake) {
      if (run.closed) return;
      if (count === 1) put(from, [mistake]);
      else singly = from + count;
    }
  }
  /** The first pictures with other settings. If they are a mistake, the ones before go on. */
  async function tryTuned() {
    const trial = tuned;
    const count = together();
    const from = Math.max(0, inTime(count));
    try {
      const some = await ask(from, count, trial.params);
      params = trial.params;
      put(from, some);
      trial.resolve();
    } catch (mistake) { trial.reject(mistake); }
    if (tuned === trial) tuned = null;
  }
  /** Whether nothing is seen of what is asked for ahead. */
  const isAllHeard = () => isPrepared && toSound && heard.shareAt(start + seconds()) === 1;
  async function keepGoing() {
    while (!closed && !run.closed) {
      if (tuned) await tryTuned();
      else if (!isAllHeard() && next - due() + together() <= AHEAD_S * fps) await askForSome();
      else await sleep(REST_MS);
    }
    tuned?.resolve();
  }

  /** Resolves when there is enough to begin with. A mistake right at the beginning is an error. */
  async function prepare() {
    const { sound } = await run.ready;
    if (sound) followSound();
    keepGoing();
    const until = performance.now() + PREPARING_MS;
    // The first one was asked for ahead of time, so it may not be due yet. Before that there is nothing to show.
    const isFirstDue = () => pictures.size > 0 && pictures.keys().next().value <= due();
    const isEnough = () => next - due() >= PREPARED_S * fps || performance.now() >= until;
    while (!isFirstDue() || !isEnough()) {
      if (closed || run.closed) throw run.closed ?? new Error('closed');
      await sleep(5);
    }
    const [first] = pictures.values();
    if (first instanceof Error) throw first;
    isPrepared = true;
  }
  function followSound() {
    const onDemand = openOnDemand(run, heard);
    toSound = openToSound({
      heard, mayFlash, which: [string - 1],
      draw(second, which, sound, moment) {
        const all = sound ? onDemand(second, moment, params) : pictureOf(pictureAt(second), run.leds);
        return all && which.map(s => all[s]);
      },
    });
  }
  /** What was asked for ahead: the bytes of the string, or to sound of the whole tree. */
  function pictureAt(second) {
    const wanted = Math.round(second * fps);
    let number = last.number;
    for (const one of pictures.keys()) if (one <= wanted && one > number) number = one;
    if (number > last.number) last = { number, picture: pictures.get(number) };
    else if (run.closed) throw run.closed;
    for (const one of pictures.keys()) if (one <= number) pictures.delete(one);
    if (last.picture instanceof Error) throw last.picture;
    return last.picture;
  }
  return {
    ready: prepare(),
    at: second => (toSound ? toSound(second, start + second)[0] : coloursOf(pictureAt(second))),
    tune(changed) {
      tuned?.resolve();                  // nobody waits for those any more
      const { promise, resolve, reject } = Promise.withResolvers();
      tuned = { params: changed, resolve, reject };
      return promise;
    },
    close() { closed = true; },
  };
}
/** An [r, g, b] for every LED. */
function coloursOf(bytes) {
  return Array.from({ length: bytes.length / 3 }, (_, i) => [bytes[3 * i], bytes[3 * i + 1], bytes[3 * i + 2]]);
}
