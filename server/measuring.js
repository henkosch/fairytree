/* On which tree our effects are measured for flashing. The effects know one tree
 * at a time. Those of this process are put up on the first tree of the home; every
 * other tree gets a copy of them (about 6 MB), once there is something to measure.
 *
 * Both have
 *   flashes(id, params, seconds, rest)   resolves to whether an effect flashes on that tree
 *   use(layout)                          the tree has another layout; resolves when that counts
 *   renew()                              the files of our effects have changed
 */
import { flashes, flashesOn, load } from '../player/effects.js';
import { log } from '../common/log.js';

/** A layout that breaks the effects is as good as none: then it is the living-room tree. */
const orNone = (put, layout) => put(layout).catch(e => {
  log('this layout cannot be used:', e.message);
  return put(null);
});

/** The effects in use. They are loaded afresh by themselves (onEdit). */
export const theEffects = { flashes, use: layout => orNone(load, layout), renew() {} };

export function aCopyOn(firstLayout) {
  let layout = firstLayout, copy = null;
  const forget = () => {
    copy = null;
  };
  return {
    async flashes(...what) {
      copy ??= orNone(flashesOn, layout);
      const measure = await copy;
      return measure(...what);
    },
    async use(next) {
      layout = next;
      forget();
    },
    renew: forget,
  };
}
