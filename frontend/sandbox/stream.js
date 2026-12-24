/* What view3d.js plays while code runs in a box: an effect whose pictures come
 * from there, asked for a little ahead. When they are late, the last one stays.
 */
import { pictureOf } from '../../effects/engine/flashing.js';
import { FPS } from './box.js';

const AHEAD = 8; // pictures
const BATCH = 4;
const AGAIN_MS = 1000; // after a mistake
const FAR_AHEAD = 5 * FPS; // what is so far from now belongs to another moment

/** An effect for view.play(). `tell(problem, over)` hears of mistakes while it
 * plays; `over` if the box is gone, otherwise it is tried again. `sound`: whether it moves to sound. */
export function streamOf(box, params, tell, { sound = false } = {}) {
  const size = 3 * box.leds.reduce((sum, n) => sum + n, 0);
  const pictures = new Map(); // picture number -> its colours
  let wanted = 0; // the number that is due
  let last = { number: -1, picture: null }; // what was shown last: [r, g, b] of every LED, for each string
  let busy = false;
  let resting = false;
  let took = 0; // how long the last answer took, in seconds
  let change = 0; // counts how often the settings have changed

  /** The first picture that is missing and can be there in time. */
  function nextMissing() {
    let from = pictures.has(wanted) ? wanted : wanted + Math.min(FPS, Math.round(took * FPS));
    while (pictures.has(from)) from++;
    return from;
  }
  async function askFor(from) {
    const changeThen = change;
    const began = performance.now();
    const { frames } = await box.frames(from, BATCH, params);
    took = (performance.now() - began) / 1000;
    if (changeThen !== change) return;
    for (let k = 0; k < BATCH; k++) pictures.set(from + k, frames.subarray(k * size, (k + 1) * size));
  }
  /** After a mistake it is tried again, if anybody still wants a picture then. */
  function rest() {
    resting = true;
    setTimeout(() => {
      resting = false;
    }, AGAIN_MS);
  }
  async function fill() {
    if (busy || resting || box.closed) return;
    const from = nextMissing();
    if (from >= wanted + AHEAD + took * FPS) return;
    busy = true;
    try {
      await askFor(from);
    } catch (e) {
      if (e.problem?.reason !== 'closed') tell(e.problem ?? { message: e.message }, box.closed);
      rest();
    }
    busy = false;
    fill();
  }
  function forget() {
    pictures.clear();
    last = { ...last, number: -1 };
  }
  /** The newest picture that is not from the future. */
  function pictureAt(frame) {
    const newest = Math.max(-1, ...[...pictures.keys()].filter(number => number <= frame));
    if (newest < 0 || newest === last.number) return last.picture;
    const picture = pictureOf(pictures.get(newest), box.leds).map(string => string.map(colour => [...colour]));
    last = { number: newest, picture };
    for (const number of pictures.keys()) if (number < newest || number > frame + FAR_AHEAD) pictures.delete(number);
    return picture;
  }
  return {
    /** The settings, from now on. */
    tune(next) {
      params = next;
      forget();
      change++;
      fill();
    },
    effect: {
      id: 'code',
      sound,
      defaults: {},
      leds: box.leds,
      /** For pictures to a microphone, which nobody can ask for ahead (effects/engine/hearing/on-demand.js). */
      run: { leds: box.leds, frames: (from, count, _, how) => box.frames(from, count, params, how) },
      /** null as long as no picture has come at all. */
      colors(t, { string }) {
        const frame = Math.round(t * FPS);
        if (frame < wanted) forget();
        wanted = frame;
        fill();
        const picture = pictureAt(frame);
        return picture && (picture[string - 1] ?? []);
      },
    },
  };
}
