/* Makes the pictures of a light show (docs/contracts/light-shows.md): one effect or film after the other, each from a
 * second of its own on, and each melting into the next. What comes out is finished: a colour for every LED, 30
 * times a second. The same show on the same tree always gives the same bytes.
 *
 * It works in small bits, for the server goes on meanwhile.
 */
import { placesOf } from '../../effects/engine/draw.js';
import { flashWatcher, pictureOf } from '../../effects/engine/flashing.js';
import { KEPT_S } from '../../effects/engine/hearing/heard.js';
import { openEffectRun } from './effect-run.js';
import { usable } from './flash-check.js';

const FPS = 30;
const TOGETHER = 15;                     // pictures drawn at once
const WORK_MS = 8;                       // so long it works before anything else gets its turn
const pause = () => new Promise(resolve => setTimeout(resolve, 1));
let newest = null;                       // whose turn it is

/** Returns a function to be awaited after each bit of work. It throws once another show is asked for: nobody waits for
 * this one any more. */
function openRests() {
  const mine = {};
  let since = performance.now();
  newest = mine;
  return async () => {
    if (newest !== mine) throw Object.assign(new Error(), { problem: { message: 'another light show was asked for', isInterrupted: true } });
    if (performance.now() - since < WORK_MS) return;
    await pause();
    since = performance.now();
  };
}

/** What a scene hears, picture by picture: `to` of effect-run.js. `pieces` in their order (hearing/sound.js). */
function openListener({ pieces, offset_s }) {
  let next = 0;
  return second => {
    const moment = second + offset_s, from = next;
    while (next < pieces.length && pieces[next].at <= moment) next++;
    // A scene in the middle of a song: what was long before it is forgotten anyway.
    return { moment, pieces: pieces.slice(from, next).filter(({ at }) => at > moment - KEPT_S) };
  };
}

/** Pictures that were finished before, after which the last one stays; without any it is dark. Returns the function that
 * gives `some` of them from number `from` on. */
function openFinished(pictures, size) {
  const all = Buffer.from(pictures ?? '', 'base64'), last = all.length / size - 1;
  return (from, some) => {
    const frames = new Uint8Array(size * some);
    for (let k = 0; k < some && last >= 0; k++) {
      const at = size * Math.min(from + k, last);
      frames.set(all.subarray(at, at + size), size * k);
    }
    return frames;
  };
}

/** Lays the pictures of a scene over those before it, `melt` pictures long more and more. */
function layOver(all, frames, { at, size, first, melt }) {
  for (let k = 0; k * size < frames.length; k++) {
    const share = melt ? Math.min(1, (at + k - first) / melt) : 1, start = (at + k) * size;
    for (let i = 0; i < size; i++) all[start + i] = Math.round(all[start + i] * (1 - share) + frames[k * size + i] * share);
  }
}
/** The whole show comes out of the dark, and goes back into it. */
function fadeEnds(all, { size, count, opening_s, ending_s }) {
  for (let number = 0; number < count; number++) {
    const second = number / FPS, left_s = (count - number) / FPS;
    const share = Math.min(opening_s ? second / opening_s : 1, ending_s ? left_s / ending_s : 1);
    if (share >= 1) continue;
    for (let i = number * size; i < (number + 1) * size; i++) all[i] = Math.round(all[i] * share);
  }
}
/** The first second in which it flashes, null if it never does. */
async function flashesAt(all, { size, count, leds, places, rest }) {
  const watch = flashWatcher(places);
  for (let number = 0; number < count; number++) {
    if (watch(pictureOf(all.subarray(number * size, (number + 1) * size), leds), number).score >= 1) return number / FPS;
    await rest();
  }
  return null;
}

/**
 * seconds, opening_s, ending_s   how long it is, and how slowly it begins and ends
 * scenes    [{ at, melt_s, second, effect, code, params, sound, pictures }]: from second `at` on `effect` is seen, from
 *           its own `second` on, and it takes `melt_s` to come. If it is null, `pictures` are seen, finished ones like
 *           `rgb` below, from the first one on, and the last one stays; if these are null, too, it is dark.
 *           `sound`: null for the made-up rhythm, or { name, offset_s }: which of the sounds it hears, and what second
 *           of it belongs to second 0 of the show
 * sounds    { name: pieces of sound }
 *
 * Resolves to { leds, count, rgb, flashes_at }: how many LEDs each string has, how many pictures there are, r, g, b of
 * every LED, string after string, picture after picture, in base64, and the second in which it flashes, or null;
 * or to { problem, scene }: which scene made what mistake. Only one is made at a time: another one ends it, with
 * `isInterrupted` in the problem.
 */
export async function drawLightShow({ seconds, opening_s, ending_s, scenes, sounds }, onLayout) {
  const layout = usable(onLayout), places = placesOf(layout), leds = places.map(string => string.length);
  const size = 3 * leds.reduce((sum, n) => sum + n, 0), count = Math.round(seconds * FPS);
  const all = new Uint8Array(size * count), rest = openRests();

  async function drawScene({ at, melt_s, second, effect, code, params, sound, pictures = null }, next) {
    const first = Math.round(at * FPS), melt = Math.round(melt_s * FPS);
    const end = next ? Math.min(count, Math.round((next.at + next.melt_s) * FPS)) : count;
    const how = { size, first, melt };
    if (effect === null) {
      const finished = openFinished(pictures, size);
      for (let number = first; number < end; number += TOGETHER) {
        layOver(all, finished(number - first, Math.min(TOGETHER, end - number)), { ...how, at: number });
        await rest();
      }
      return;
    }
    const run = openEffectRun({ effect, code }, { layout, background: true });
    const hear = sound && openListener({ pieces: sounds[sound.name], offset_s: sound.offset_s });
    // Every picture has a moment of the sound for itself.
    const together = hear ? 1 : TOGETHER, own = Math.round(second * FPS);
    try {
      await run.ready;
      for (let number = first; number < end; number += together) {
        const some = Math.min(together, end - number);
        const { frames } = await run.frames(own + number - first, some, params, hear ? { to: hear(number / FPS) } : {});
        layOver(all, frames, { ...how, at: number });
        await rest();
      }
    } finally {
      run.close();
    }
  }

  for (const [scene, what] of scenes.entries()) {
    try {
      await drawScene(what, scenes[scene + 1]);
    } catch (e) {
      return { scene, problem: e.problem ?? { message: e.message } };
    }
  }
  fadeEnds(all, { size, count, opening_s, ending_s });
  const flashes_at = await flashesAt(all, { size, count, leds, places, rest });
  return { leds, count, rgb: Buffer.from(all.buffer).toString('base64'), flashes_at };
}
