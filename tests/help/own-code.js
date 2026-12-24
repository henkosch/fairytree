/* For the tests: runs the text of an effect in the sandbox, as the players do with what somebody wrote. */
import { effectsOf } from '../../server/shows/own-effect-files.js';
import { openEffectRun } from '../../player/drawing/effect-run.js';
import { layoutInUse } from '../../player/drawing/built-in-effects.js';
import { placesOf } from '../../effects/engine/draw.js';
import { runFlashes } from '../../effects/engine/flashing.js';

/** `use(run)` with the run of this text in the sandbox, as in the players, on the tree in use. */
export async function withCode(text, use, name = 'x') {
  const [code] = effectsOf({ [name + '.js']: text });
  const run = openEffectRun({ effect: code.id, code });
  try {
    await run.ready;
    return await use(run);
  } finally {
    run.close();
  }
}
/** The pictures of one string, each a row of numbers, from a second on, 30 for each second. */
export async function picturesOf(run, string, from_s, count) {
  const size = 3 * run.leds[string - 1];
  const pictures = [];
  for (let k = 0; k < count; k += 10) {
    const { frames } = await run.frames(from_s * 30 + k, Math.min(10, count - k), {}, { string });
    for (let at = 0; at < frames.length; at += size) pictures.push([...frames.subarray(at, at + size)]);
  }
  return pictures;
}
/** Whether it flashes on the tree in use. */
export const flashesOf = (run, seconds) => runFlashes(run, placesOf(layoutInUse()), {}, { seconds });
