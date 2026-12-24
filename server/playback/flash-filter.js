/* What may be on the tree: a show that flashes only if anything may flash. Those
 * of one's own are checked for that after they were saved; until then nobody
 * knows, so they are not chosen by themselves, but not taken off either. The answers
 * are in the catalogue; flash-checks.js finds them out, scheduler.js goes by what is here.
 */

/** `mayFlash()` is the home's answer; `find` and `isMeasuring` are the catalogue's, `book` has the groups. */
export function openFlashFilter({ mayFlash, find, isMeasuring, book }) {
  /** Whether a show may be chosen by itself. */
  function isPlayable(id) {
    const found = find(id);
    if (!found || isMeasuring(id)) return false;
    return mayFlash() || (!found.flashes && found.measured);
  }
  return {
    isPlayable,
    /** What a slot asks for, as far as it can be on: one show, or those of a group. */
    playableOf: ({ show, group }) => (show ? [show] : book.group(group)?.shows ?? []).filter(isPlayable),
    /** Whether something it asks for may turn out to be playable: it was not checked yet. */
    isUnchecked({ show, group }) {
      const asked = [show, ...(book.group(group)?.shows ?? [])].filter(Boolean);
      return !mayFlash() && asked.some(id => find(id)?.measured === false);
    },
    /** Whether a show that is on (null: lights off) has to go. */
    mustGo(id) {
      const found = id === null ? null : find(id);
      return !!found?.flashes && found.measured && !isMeasuring(id) && !mayFlash();
    },
  };
}
