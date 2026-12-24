/* In the online demo, too, nothing may flash if somebody does not want that: what is
 * not known yet is held back until it is checked. The rules are the server's
 * (effects/engine/catalogue/held-back.js, own-flash-checks.js).
 */
import { find, isMeasuring } from '../../../effects/engine/catalogue/catalogue.js';
import { flashes, secondsOf } from '../../../effects/engine/flashing.js';
import { openHeldBack, seenOf } from '../../../effects/engine/catalogue/held-back.js';
import { openOwnFlashChecks } from '../../../shared/own-flash-checks.js';

/** `keeping` as in keeping.js. `changed()` is called when more is known, and `replace()` when what is on
 * flashes and must not be on. */
export function openFlashChecks({ keeping, changed, replace }) {
  const { book } = keeping;
  // Profiles and recipes are checked one after the other, without holding up the picture, and what somebody
  // tunes before it is put on.
  const checks = openOwnFlashChecks({
    book: {
      ...book,
      measured(entry, answer) {
        book.measured(entry, answer);
        changed();
      },
    },
    async checkEverywhere(id, params, { seconds, rest_ms }) {
      const { effect } = find(id);
      return flashes(effect, params, secondsOf(seconds, effect.sound), rest_ms);
    },
    isMeasuring,
  });
  const mayPlay = (show, params) => keeping.get('flashing') || checks.isCalm(show, params);
  /** What is seen of the show that is on: if nothing may flash, only what is known to be harmless. */
  const seen = () => seenOf(keeping.get('show'), { find, mayPlay });
  const heldBack = openHeldBack({
    show: {
      get: () => keeping.get('show'),
      isHeldBack: () => seen().params !== keeping.get('show').params,
      renewed: changed,
    },
    find,
    wouldFlash: checks.wouldFlash,
    replace,
  });
  return {
    seen,
    /** Whether a show may be seen as it was saved. */
    isAllowed: id => !!find(id) && mayPlay(find(id), {}),
    /** Resolves to whether a show would flash with these settings. */
    wouldFlash: checks.wouldFlash,
    /** Checks in the background what nobody has checked yet. */
    checkAll: checks.checkAll,
    /** Checks what is held back now. */
    checkHeldBack: heldBack.check,
  };
}
