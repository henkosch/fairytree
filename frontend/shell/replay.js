/* Plays a program from the effect editor without the editor, on this screen
 * only: for going back to it. It runs in a closed box like there, and may do no
 * more: one that is broken or flashes when nothing may is not played.
 */
import { packCode } from '../own/code-links.js';
import { endedBadly, starting, wentWell } from '../own/works.js';
import { openBox } from '../sandbox/box.js';
import { flashes, record } from '../sandbox/recording.js';
import { streamOf } from '../sandbox/stream.js';

/** Resolves to { effect, close }, or to { problem } if it cannot be played: 'broken' or
 * 'flashing'. `failed()` is called if it breaks later. */
export async function replay({ work, noted = work, text }, { layout, mayFlash, failed }) {
  if (endedBadly(noted)) return { problem: 'broken' };
  const leds = layout.strings.map(s => s.points.length);
  const box = openBox(text, layout, { leds });
  let made;
  starting(noted, { by: 'replay' });
  try {
    made = await box.ready;
    await box.frames(0, 3, {});
    if (!mayFlash && !made.sound && (await flashes(await record(box, {}, { seconds: 15 }), layout))) {
      box.close();
      return { problem: 'flashing' };
    }
  } catch (e) {
    box.close();
    return { problem: 'broken' };
  } finally {
    wentWell(noted, { by: 'replay' });
  }
  return {
    effect: streamOf(box, {}, (problem, over) => {
      if (over) failed();
    }, made).effect,
    close: () => box.close(),
  };
}
/** The end of an address that carries the program, or null if it is too long for one. */
export const wordOf = text => packCode(text).catch(() => null);
