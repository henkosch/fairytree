/* Finds out whether an effect flashes on the tree of a layout: has it drawn, and
 * web/shared/flashing.js look at the pictures. flashing.js asks for it. Our own
 * effects are drawn in this process, on one tree after the other. */
import { openRun } from '../player/run.js';
import { placesOf } from '../web/effects/draw.js';
import { runFlashes } from '../web/shared/flashing.js';
import livingRoom from '../web/trees/living_room.js';

/** A layout that breaks the effects is as good as none: then it is the living-room tree, as in player.js. */
export function usable(layout) {
  try {
    placesOf(layout);
    return layout;
  } catch {
    return livingRoom;
  }
}

/** Returns the check() of one tree, see flashing.js. `layoutNow()` says where its LEDs are, and `codeOf(id)`
 * gives the text of an effect somebody wrote. */
export function checkOn(layoutNow, codeOf) {
  return async (id, params, { seconds, rest_ms }) => {
    const layout = usable(layoutNow()), run = openRun({ effect: id, code: codeOf(id) }, { layout, background: true });
    try {
      return await runFlashes(run, placesOf(layout), params, { seconds, rest: rest_ms });
    } finally {
      run.close();
    }
  };
}
