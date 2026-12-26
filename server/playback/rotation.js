/* The shows of a group taking turns: which one is next, and when. Whether a group
 * takes turns at all is decided in scheduler.js. */
import { nextOf } from '../../effects/engine/catalogue/book.js';

const REMEMBERED = 10;                   // shows: none of the last few comes again
/** Each time up to a fifth more or less, so it never looks like a machine. */
const LEAST = 0.8, SPREAD = 0.4;

/**
 * show            what the tree shows (current-show.js)
 * book            the groups
 * isPlayable(id)  whether a show may be chosen by itself
 * clock           seconds that only ever run forward
 */
export function openRotation({ show, book, isPlayable, clock }) {
  const recent = [];
  let endsAt = 0;                        // of the show that is on
  const covering = new Set();            // what covers it just now: until all of that is gone its turn stands still
  let pausedAt = null;                   // since when its turn stands still, or null
  function note() {
    const { id } = show.get();
    if (!id || id === recent.at(-1)) return;
    recent.push(id);
    if (recent.length > REMEMBERED) recent.shift();
  }
  note();
  show.onChange(note);

  /** Those of a group that can have a turn. */
  const pool = group => (book.group(group)?.shows ?? []).filter(isPlayable);
  return {
    pool,
    /** Whose turn is next, null for nobody's. */
    next: group => nextOf(pool(group), recent),
    /** What is on the tree gets a full turn of about so many seconds from now. */
    begin(turn_s) {
      endsAt = clock() + turn_s * (LEAST + SPREAD * Math.random());
      if (pausedAt !== null) pausedAt = clock();
    },
    /** `what` covers the show from now on, or not any more. */
    pause(what, isPaused) {
      if (isPaused) covering.add(what);
      else covering.delete(what);
      if (covering.size) pausedAt ??= clock();
      else if (pausedAt !== null) {
        endsAt += clock() - pausedAt;
        pausedAt = null;
      }
    },
    isOver: () => pausedAt === null && clock() >= endsAt,
    left_s: () => endsAt - (pausedAt ?? clock()),
  };
}
