/* Running a program in its closed box (../../sandbox/) to see whether it works,
 * before its pictures may be seen.
 */
import { JUST_BEGUN } from '../../../effects/engine/hearing/sound.js';
import { FPS, openBox } from '../../sandbox/box.js';
import { flashes, record } from '../../sandbox/recording.js';

const LOOKED_AT = 3; // pictures at each moment
const LATER_S = 60; // some mistakes wait: a minute later it has to work, too
const MEASURED_S = 15; // how much of it is looked at to say whether it flashes
/** For a program whose loops are counted: it is slower, and has to come to an end by itself. */
const PATIENCE = { library: 60, code: 14, frames: 14 };

/** The tree that programs are tried on: { layout, leds, boxFor(text) }, `leds` being how many each string has. */
export function treeOf(layout) {
  const leds = layout.strings.map(string => string.points.length);
  return { layout, leds, boxFor: (text, patience) => openBox(text, layout, { leds, ...(patience && { patience }) }) };
}

/** Looks at what is in a box as it begins, at picture number `now`, and later. Resolves to { made }, what the program
 * exports, or to { problem, at }: what is wrong (shared/sandbox-answers.js), and at which picture. */
export async function tryOut(box, now, { mayFlash }) {
  let at = 0;
  try {
    const made = await box.ready;
    if (made.sound) await box.frames(0, 1, {}, { to: JUST_BEGUN });
    for (at of [0, now, now + LATER_S * FPS]) await box.frames(at, LOOKED_AT, {});
    // To sound it is drawn softly where nothing may flash.
    const isRefused = !made.sound && !mayFlash() && (await flashes(await record(box, {}, { seconds: MEASURED_S }), box.layout));
    return isRefused ? { problem: { flashing: true }, at } : { made };
  } catch (e) {
    return { problem: e.problem ?? { message: e.message }, at };
  }
}
/** The same program once more, with every loop counted (loops.js): the one that never ends says its line. Resolves
 * to that problem, to { ends: true } if there is none, or to null if something else went wrong. */
export async function findLoop(countingText, at, tree) {
  const box = tree.boxFor(countingText, PATIENCE);
  try {
    await box.ready;
    await box.frames(at, LOOKED_AT, {});
    return { ends: true };
  } catch (e) {
    return e.problem?.loop ? e.problem : null;
  } finally {
    box.close();
  }
}
