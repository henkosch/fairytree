/* Undo and redo of the lab: the states that the work had before, and those that
 * were undone. What a state is, only the lab knows (workbench.js).
 */

/** `kept` is what states() gave when the lab was closed. */
export function openHistory(kept = { past: [], ahead: [] }) {
  let { past, ahead } = kept;
  let dragged = ''; // the slider or colour that is being changed just now

  /** From one list to the other: `now` goes there, the last one of `from` comes back. */
  function step(from, to, now) {
    dragged = '';
    if (!from.length) return null;
    to.push(now);
    return from.pop();
  }
  return {
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return ahead.length > 0;
    },
    /** Something is about to change; `now` is how it is until then. While `what` is being dragged, all of it is one
     * step. */
    note(now, what = '') {
      if (!what || what !== dragged) past.push(now);
      dragged = what;
      ahead = [];
    },
    /** The slider was let go: the next move is another step. */
    letGo() {
      dragged = '';
    },
    /** Each gives the state to go to, or null. */
    undo: now => step(past, ahead, now),
    redo: now => step(ahead, past, now),
    /** Another work: only these can be undone. */
    restart(states = []) {
      past = [...states];
      ahead = [];
      dragged = '';
    },
    /** The work goes on under another name, and `change(state)` gives every state that name. What was made by chance
     * before it is another work: undo does not lead there any more. */
    goOnAs(change, { now, isByChance }) {
      const last = list => list.findLastIndex(isByChance);
      past = isByChance(now) ? [] : past.slice(Math.max(0, last(past)));
      ahead = ahead.slice(last(ahead) + 1);
      past = past.map(change);
      ahead = ahead.map(change);
    },
    states: () => ({ past, ahead }),
  };
}
