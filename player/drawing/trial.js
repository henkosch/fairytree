/* Tries an effect somebody wrote before it may go on the tree: does it work, is
 * it fast enough, can one see it, and does it flash? It runs in the sandbox
 * like everywhere else (effect-run.js), so nothing it does harms whoever tries it.
 */
import { placesOf } from '../../effects/engine/draw.js';
import { runFlashes, secondsOf } from '../../effects/engine/flashing.js';
import { JUST_BEGUN } from '../../effects/engine/hearing/sound.js';
import { refusal } from '../../shared/reasons.js';
import livingRoom from '../../shared/trees/living_room.js';
import { openEffectRun } from './effect-run.js';

const FPS = 30;
/** Of the 33 ms a frame has. In time of the processor: a busy computer is not the effect's fault. */
const SLOWEST_MS = 25;
/** Colours above this can be seen. */
const VISIBLE = 20;
/** Two seconds of every frame, then a quarter of an hour in steps. The steps are uneven, so that they never
 * fall in with a beat. */
const PARTS = [{ from: 0, count: 2 * FPS, fps: FPS }, { from: 1, count: 116, fps: 1 / 7.7 }];
const TOGETHER = 4;
const FLASHING_S = 30;
/** Enough for the slowest computer. */
const LONGEST_MS = 10 * 60000;
/** These may come from a busy computer: another time it may be good. */
const PASSING = ['slow', 'endless', 'long', 'memory', 'ended', 'untried'];

/** Resolves to what the page is told of it, on the tree of this layout. */
async function tryOn(code, layout, patience_s) {
  const run = openEffectRun({ code }, { layout, background: true, patience_s });
  const longest = setTimeout(run.close, LONGEST_MS, 'long');
  try {
    const { mood, sound, defaults, titles, stories } = await run.ready;
    if (sound) await run.frames(0, 1, {}, { to: JUST_BEGUN });
    let brightest = 0;
    let spent_ms = 0;
    let made = 0;
    for (const { from, count, fps } of PARTS) {
      for (let k = 0; k < count; k += TOGETHER) {
        const { frames, ms } = await run.frames(from + k, TOGETHER, {}, { fps });
        for (const value of frames) brightest = Math.max(brightest, value);
        spent_ms += ms * TOGETHER;
        made += TOGETHER;
      }
    }
    if (brightest <= VISIBLE) throw refusal('dark');
    // For one string, as every player draws only its own.
    const each_ms = spent_ms / made / run.leds.length;
    if (each_ms > SLOWEST_MS) throw refusal('slow', { needed: Math.round(each_ms), most: SLOWEST_MS });
    const flashes = await runFlashes(run, placesOf(layout), {}, { seconds: secondsOf(FLASHING_S, sound) });
    return { mood, sound, defaults, titles, stories, flashes };
  } finally {
    clearTimeout(longest);
    run.close();
  }
}
/** Tries it on each of these layouts, one for each tree of the home. Always resolves: to { good } or to
 * { problem, passing }. One mistake on any of the trees is an error, and what flashes on any of them flashes.
 * `passing` marks an answer that may be another one tomorrow. */
export async function tryOut(code, layouts, { patience_s } = {}) {
  try {
    const answers = [];
    for (const layout of layouts) answers.push(await tryOn(code, layout ?? livingRoom, patience_s));
    return { good: { ...answers[0], flashes: answers.some(answer => answer.flashes) } };
  } catch (e) {
    const { message, reason, values, file = code.file, line } = { message: e.message, ...e.known, ...e.problem };
    return { passing: PASSING.includes(reason), problem: { message, reason, values, file, line } };
  }
}
