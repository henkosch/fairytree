/* What `npm run check` measures, for one effect in the page: each number with
 * a verdict. What it means, and what would help, is in locales/LANGUAGE/code.js. */
import { contrast, flips, light, movement } from '../../../shared/measure.js';
import { FPS } from '../../sandbox/box.js';
import { flashes, record } from '../../sandbox/recording.js';

const FROM = 5;
const SECONDS = 30;
const pause = () => new Promise(r => setTimeout(r));

/** Resolves to [{ key, value, verdict }]: `verdict` is good, low or high. `night` effects may be dim and slow. */
export async function check(box, params, { night, told }) {
  const recording = await record(box, params, { from: FROM, seconds: SECONDS, told: share => told(0.8 * share) });
  const { frames, ms } = recording;
  const leds = box.leds.reduce((a, n) => a + n, 0);
  function between(value, low, high) {
    if (value < low) return 'low';
    return value > high ? 'high' : 'good';
  }
  const result = [];
  const add = async (key, value, verdict) => {
    result.push({ key, value, verdict });
    told(0.8 + 0.03 * result.length);
    await pause();
  };
  await pause();
  const bright = light(frames);
  // Of a tree that is dark all the time there is nothing more to say.
  if (bright < 0.2) return [{ key: 'light', value: 0, verdict: 'dark' }];
  const moves = movement(frames, FPS, FPS / 2);
  const dark = contrast(frames);
  const jumps = ((flips(frames) / SECONDS) * 200) / leds;
  await add('flashes', null, (await flashes(recording, box.layout)) ? 'high' : 'good');
  await add('moves', Math.round(100 * moves), between(moves, night ? 0.08 : 0.18, 0.65));
  await add('contrast', Math.round(100 * dark), between(dark, 0.8, 1));
  await add('light', Math.round(bright), night ? between(bright, 2, 14) : between(bright, 6, 55));
  await add('flicker', Number(jumps.toFixed(1)), between(jumps, 0, 5));
  // For one string of the tree, as in the guide; the frames were all strings together.
  const each = ms / box.leds.length;
  await add('time', Number(each.toFixed(each < 1 ? 2 : 1)), between(each, 0, 3));
  return result;
}
