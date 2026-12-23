/* Our effects know one tree at a time. Those of this process stand on the first
 * tree of the home; every other tree gets a copy of them (about 6 MB), once
 * something has to be checked on it.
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

/** Those of this process. They are loaded afresh by themselves (onEdit). */
export const effectsInUse = { effects: inUse, use: layout => orNone(load, layout), renew() {} };

export function copyOnTree(firstLayout) {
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

/** Returns the check() for the tree these stand on, see flashing.js. `codeOf(id)` gives the text of an
 * effect somebody wrote. */
export function checkOn({ effects }, codeOf) {
  return async (id, params, { seconds, rest_ms }) => {
    const standing = await effects();
    const run = openRun({ effect: id, code: codeOf(id) }, { effects: standing, background: true });
    try {
      return await runFlashes(run, placesOf(standing.layout), params, { seconds, rest: rest_ms });
    } finally {
      run.close();
    }
  };
}
