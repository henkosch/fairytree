/* Finds out whether an effect flashes on the tree of a layout: has it drawn (effect-run.js), and
 * effects/engine/flashing.js look at the pictures. The server decides what has to be checked,
 * and keeps the answers (server/playback/flash-checks.js). Our own effects are drawn in this process, on
 * one tree after the other.
 */
import { placesOf } from '../../effects/engine/draw.js';
import { runFlashes, secondsOf } from '../../effects/engine/flashing.js';
import livingRoom from '../../shared/trees/living_room.js';
import { openEffectRun } from './effect-run.js';

/** A layout that breaks the effects is as good as none: then it is the living-room tree, as in
 * string/string-program.js. */
export function usable(layout) {
  try {
    placesOf(layout);
    return layout;
  } catch {
    return livingRoom;
  }
}

/** Looks at the first `seconds` of an effect with these settings; `code` is its text, if somebody wrote it. The longer
 * it rests between two bits of work (`rest_ms`), the less anything else notices. Resolves to
 *   { flashes }   whether it does
 *   { problem }   an own effect made a mistake
 *   null          nobody wants to know any more: `isOver()` */
export async function checkFlashing({ effect, code, params, seconds, rest_ms }, onLayout, isOver) {
  const layout = usable(onLayout), run = openEffectRun({ effect, code }, { layout, background: true });
  function goOn() {
    if (isOver()) throw new Error('over');
  }
  try {
    const { sound } = await run.ready;
    return { flashes: await runFlashes(run, placesOf(layout), params, { seconds: secondsOf(seconds, sound), rest: rest_ms, goOn }) };
  } catch (e) {
    if (isOver()) return null;
    if (e.problem) return { problem: e.problem };
    throw e;
  } finally {
    run.close();
  }
}
