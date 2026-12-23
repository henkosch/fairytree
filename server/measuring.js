/* Measures on the tree of a layout whether an effect flashes. Our own effects are
 * drawn in this process, on one tree after the other. */
import { openRun } from '../player/run.js';
import { placesOf } from '../web/effects/draw.js';
import { runFlashes } from '../web/shared/flashing.js';
import livingRoom from '../web/trees/living_room.js';

/** A layout that breaks the effects is as good as none: then it is the living-room tree, as in player.js. */
function usable(layout) {
  try {
    placesOf(layout);
    return layout;
  } catch {
    return livingRoom;
  }
}

/** Returns flashes(id, params, seconds, rest), which resolves to whether an effect flashes on that tree. `layoutNow()`
 * says where its LEDs are, and `codeOf(id)` gives the text of an effect somebody wrote. */
export function measuringOn(layoutNow, codeOf) {
  return async (id, params, seconds, rest) => {
    const layout = usable(layoutNow()), run = openRun({ effect: id, code: codeOf(id) }, { layout, background: true });
    try {
      return await runFlashes(run, placesOf(layout), params, { seconds, rest });
    } finally { run.close(); }
  };
}
