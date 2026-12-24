/* Finds out whether an effect flashes on the tree of a layout: has it drawn, and
 * effects/engine/flashing.js look at the pictures. flashing.js asks for it. Our own
 * effects are drawn in this process, on one tree after the other. */
import { openRun } from '../player/run.js';
import { placesOf } from '../effects/engine/draw.js';
import { runFlashes } from '../effects/engine/flashing.js';
import { Refused } from './http.js';
import livingRoom from '../shared/trees/living_room.js';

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
 * gives the text of an effect somebody wrote. `isOver()`: the tree is closed, and a check that is under way ends with
 * an error. */
export function checkOn(layoutNow, codeOf, isOver = () => false) {
  function goOn() {
    if (isOver()) throw new Refused(409, 'changed meanwhile');
  }
  return async (id, params, { seconds, rest_ms }) => {
    goOn();
    const layout = usable(layoutNow()), run = openRun({ effect: id, code: codeOf(id) }, { layout, background: true });
    try {
      return await runFlashes(run, placesOf(layout), params, { seconds, rest: rest_ms, goOn });
    } finally {
      run.close();
    }
  };
}
