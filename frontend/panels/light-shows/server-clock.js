/* What time it is on the server, on the clock of this page (performance.now()). The page asks, and the answer says when
 * the question came and when the answer went. How long each of the two ways took nobody knows, only both together; so
 * the quicker they were, the less it can be wrong.
 */
const KEPT = 40;
/** Two clocks never go quite alike: so much more unsure it is for each second that has passed. */
const DRIFT = 0.00005;

/** Returns { note(times), ahead_s(now_s) }: note() after each answer, all in seconds: `sent_s` and `got_s` on our clock,
 * `received_s` and `answered_s` on that of the server. `ahead_s` is what to add to our time, null while nothing is known. */
export function openServerClock() {
  let known = [];                        // { ahead_s, unsure_s, at_s }
  const unsureNow = ({ unsure_s, at_s }, now_s) => unsure_s + DRIFT * Math.abs(now_s - at_s);
  const best = now_s => known.reduce((a, b) => (unsureNow(b, now_s) < unsureNow(a, now_s) ? b : a));

  return {
    note({ sent_s, received_s, answered_s, got_s }) {
      const one = {
        ahead_s: (received_s - sent_s + (answered_s - got_s)) / 2,
        unsure_s: (got_s - sent_s - (answered_s - received_s)) / 2,
        at_s: got_s,
      };
      // Both cannot be true: the server was started anew, and its clock with it.
      const isAnother = known.length > 0 &&
        Math.abs(one.ahead_s - best(got_s).ahead_s) > 0.01 + 2 * (unsureNow(best(got_s), got_s) + one.unsure_s);
      known = isAnother ? [one] : [...known, one].slice(-KEPT);
    },
    ahead_s: now_s => (known.length ? best(now_s).ahead_s : null),
  };
}
