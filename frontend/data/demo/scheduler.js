/* What plays in the online demo: what somebody has chosen, or one of a group after the
 * other. On the server that is server/playback/scheduler.js, for a timetable, too.
 */
import { nextOf } from '../../../effects/engine/catalogue/book.js';

/** So long each of a group plays: chance decides between the two, in seconds. */
const TURN_S = [120, 180];
const turnMs = () => 1000 * (TURN_S[0] + Math.random() * (TURN_S[1] - TURN_S[0]));

/** `keeping` as in keeping.js. `isAllowed(id)` says whether a show may be seen, and `changed()` is called when
 * another one has its turn. */
export function openScheduler({ keeping, isAllowed, changed }) {
  const { book } = keeping;
  const recent = []; // the ids of what was on, the latest last
  let since = Date.now(); // when the show began
  let timer = 0;
  let next = 0; // when the next one of the group comes

  const isOn = id => keeping.get('show').id === id;
  const inTurn = () => book.group(book.rotation().group).shows.filter(isAllowed);
  /** Puts a show on, or switches the lights off with null. The same one with other settings goes on. */
  function play(id, params = {}) {
    const before = keeping.get('show');
    if (id !== before.id) since = Date.now();
    if (id === null && before.id !== null) keeping.set({ last: before });
    keeping.set({ show: { id, params } });
    if (id !== null && id !== recent.at(-1)) recent.push(id);
  }
  /** Another one of the group, if there is any that may be seen. */
  function playNext() {
    const id = nextOf(inTurn(), recent);
    if (id) play(id);
  }
  /** From now on it is a full turn, or `wait` milliseconds, until the next one of the group. */
  function startTurn(wait = turnMs()) {
    clearTimeout(timer);
    if (!book.rotation().on) return;
    next = Date.now() + wait;
    timer = setTimeout(() => {
      if (!isOn(null)) playNext();
      startTurn();
      changed();
    }, wait);
  }
  return {
    play,
    playNext,
    startTurn,
    isOn,
    /** For how long the show has been on. */
    seconds: () => (Date.now() - since) / 1000,
    /** Seconds until the next one; null if there is none to come. */
    secondsLeft() {
      const hasOthers = book.rotation().on && inTurn().some(id => !isOn(id));
      return hasOthers ? Math.max(0, Math.round((next - Date.now()) / 1000)) : null;
    },
  };
}
