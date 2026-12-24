/* What the server last said about a tree, and what was chosen here since. The answers
 * may come in another order than the questions. What was chosen here counts at once,
 * and an answer to a question from before the choice is old news, however late it
 * arrives.
 */
const seconds = () => performance.now() / 1000;

/** `first` is its first state (docs/contracts/http.md). */
export function openLastSaid(first) {
  const heard = ({ show: { id, params = {} }, shown_s: shownFor }, late) => ({
    id,
    params,
    start: seconds() - shownFor - late,
  });
  let last = first;
  let heardAt = seconds();
  let show = heard(first, 0); // what is on the tree: { id, params, start }
  let turn = 0; // tells before a choice from after
  let asked = 0; // questions are numbered; an answer older than another one is not used
  let newest = 0;

  /** Seconds until the group's next one: what the server said, less what has passed since. */
  const less = said => Math.max(0, said - (seconds() - heardAt));
  const left = () => (typeof last.next_s === 'number' ? less(last.next_s) : null);
  /** What is there only for a moment, and for how much longer. */
  const moment = () => (last.moment ? { ...last.moment, left_s: less(last.moment.left_s) } : null);
  return {
    get last() {
      return last;
    },
    /** For hear(): the number of a question, and how often something had been chosen when it was asked. */
    nextNumber: () => ++asked,
    get turn() {
      return turn;
    },
    /** `answer` as from ask(). `isChoosing`: a choice is still on its way, so it does not say what plays. */
    hear({ body, late_s: late }, { number, turn: then, isChoosing }) {
      if (then === turn && !isChoosing) show = heard(body, late);
      if (number <= newest) return;
      newest = number;
      last = body;
      heardAt = seconds();
    },
    /** Something is chosen here. */
    choose(id, params) {
      turn++;
      show = { id, params, start: id === show.id ? show.start : seconds() };
    },
    /** The choice has arrived, or was refused: what is asked from now on knows of it. */
    settle() {
      turn++;
    },
    /** The state for the page. */
    state: () => ({
      ...last,
      show: { id: show.id, params: show.params, seconds: seconds() - show.start },
      next_s: left(),
      moment: moment(),
    }),
  };
}
