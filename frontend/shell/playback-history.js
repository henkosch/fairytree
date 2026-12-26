/* What was on the screen before, for the buttons "back" and "forward". Plain
 * steps in a list: no page, no tree. Kept for this tab, so a reload loses nothing.
 *
 *   { key, ... }   `key` says what it is; the rest is what somebody needs to play
 *                  it again. While the key stays the same it is one step, however
 *                  much is changed.
 */
const MOST = 50;
const isStep = s => typeof s === 'object' && s !== null && typeof s.key === 'string';

/** `kept` is what `keep({ list, at })` was called with the last time. */
export function openPlaybackHistory(kept, keep = () => {}) {
  let list = Array.isArray(kept?.list) ? kept.list.filter(isStep).slice(-MOST) : [];
  let at = Math.min(Math.max(Number.isInteger(kept?.at) ? kept.at : list.length - 1, 0), list.length - 1);
  const save = () => keep({ list, at });
  return {
    get now() {
      return list[at] ?? null;
    },
    get length() {
      return list.length;
    },
    /** This is on the screen now. A new step takes the place of those one had gone back from. */
    record(step) {
      if (list[at]?.key === step.key) list[at] = step;
      else if (list[at + 1]?.key === step.key) list[++at] = step;
      else {
        list = [...list.slice(0, at + 1), step].slice(-MOST);
        at = list.length - 1;
      }
      save();
    },
    /** The screen goes back to this by itself, because what covered it was closed: that is a step back. */
    returned(step) {
      if (list[at - 1]?.key === step.key) {
        list[--at] = step;
        save();
      } else this.record(step);
    },
    /** What lay over this is over: that is a step back, and forward leads to it again, also if this has begun only
     * under it. Then it takes its place before it. */
    uncovered(step) {
      if (list[at - 1]?.key === step.key) list[--at] = step;
      else {
        // One had gone back from this to what covered it.
        if (list[at + 1]?.key === step.key) list.splice(at + 1, 1);
        list.splice(at, 0, step);
        if (list.length > MOST && at > 0) {
          list.shift();
          at--;
        } else list = list.slice(0, MOST);
      }
      save();
    },
    /** What is on goes on as something else: it was saved, or what it was made of is gone. */
    rename(step) {
      if (!list.length) return this.record(step);
      list[at] = step;
      // The same thing twice in a row is one step.
      if (list[at + 1]?.key === step.key) list.splice(at + 1, 1);
      if (list[at - 1]?.key === step.key) list.splice(--at, 1);
      save();
    },
    /** Where the next one is that can be played, `by` -1 or 1 from there; -1 if there is none. */
    find(by, usable, from = at) {
      for (let i = from + by; i >= 0 && i < list.length; i += by) if (usable(list[i])) return i;
      return -1;
    },
    step: i => list[i] ?? null,
    get at() {
      return at;
    },
    go(i) {
      at = i;
      save();
    },
  };
}

/** "1:40", and nothing below zero. */
export const minutes = seconds => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
