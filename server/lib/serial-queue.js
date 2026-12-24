/* Questions that take a while, one after the other for each subject. While
 * somebody drags a slider only the newest settings matter: a question that is
 * only for `tuning` takes the place of the one before that still waits. Every
 * other question gets its own answer. */

/** The error for a question whose place was taken: it has `replaced`. */
const replaced = () => Object.assign(new Error('newer settings came'), { replaced: true });

export function openSerialQueue() {
  const lines = new Map();               // subject -> the questions that wait: { ask, tuning, resolve, reject }

  async function work(subject, waiting) {
    while (waiting.length) {
      const { ask, resolve, reject } = waiting.shift();
      await ask().then(resolve, reject);
    }
    lines.delete(subject);
  }
  /** Resolves to what `ask()` resolves to, when its turn has come. */
  return (subject, ask, { tuning = false } = {}) => new Promise((resolve, reject) => {
    const question = { ask, tuning, resolve, reject };
    const waiting = lines.get(subject);
    if (!waiting) {
      const first = [question];
      lines.set(subject, first);
      work(subject, first);
      return;
    }
    const before = tuning ? waiting.findIndex(one => one.tuning) : -1;
    if (before < 0) waiting.push(question);
    else waiting.splice(before, 1, question)[0].reject(replaced());
  });
}
