/* On which tree flashing is measured. Our effects know one tree at a time. Those
 * of this process are put up on the first tree of the home; every other tree gets
 * a copy of them (about 6 MB), once there is something to measure.
 *
 * Both have
 *   effects()     the effects on that tree (openEffects in player/effects.js), or a promise of them
 *   use(layout)   the tree has another layout; resolves when that counts
 *   renew()       the files of our effects have changed
 */
import { inUse, load, openEffects } from '../player/effects.js';
import { openRun } from '../player/run.js';
import { placesOf } from '../web/effects/draw.js';
import { runFlashes } from '../web/shared/flashing.js';
import { log } from '../common/log.js';

/** A layout that breaks the effects is as good as none: then it is the living-room tree. */
const orNone = (put, layout) => put(layout).catch(e => {
  log('this layout cannot be used:', e.message);
  return put(null);
});

/** The effects in use. They are loaded afresh by themselves (onEdit). */
export const theEffects = { effects: inUse, use: layout => orNone(load, layout), renew() {} };

export function aCopyOn(firstLayout) {
  let layout = firstLayout, copy = null;
  const forget = () => {
    copy = null;
  };
  return {
    effects() {
      copy ??= orNone(openEffects, layout);
      return copy;
    },
    async use(next) {
      layout = next;
      forget();
    },
    renew: forget,
  };
}

/** Returns flashes(id, params, seconds, rest), which resolves to whether an effect flashes on one of
 * these. `codeOf(id)` gives the text of an effect somebody wrote. */
export function measuringOn({ effects }, codeOf) {
  return async (id, params, seconds, rest) => {
    const standing = await effects();
    const run = openRun({ effect: id, code: codeOf(id) }, { effects: standing, background: true });
    try {
      return await runFlashes(run, placesOf(standing.layout), params, { seconds, rest });
    } finally { run.close(); }
  };
}
