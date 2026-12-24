/* Asks a process that nobody trusts: a line of JSON for a question, a line of
 * JSON for the answer, one after the other. An answer that is too long, does
 * not come in time or was never asked for ends the process. */

const TICK_MS = 250;
/** A tick that comes later than this says that this computer is busy, or slept: then the process could not
 * work either. */
const LATE_MS = 2 * TICK_MS;
const LATE_COUNTS = 0.25;

/** `child` has pipes for its input and output. `ended(reason)` is called once, when there will be no more
 * answers: 'endless' (none came in time), 'rules', 'ended' (by itself), 'untried' (it did not even start),
 * or what end() or the process itself said. */
export function openLineProtocol(child, ended) {
  let waiting = null;                    // the question without an answer: { resolve, reject, longest }
  let ticking = null;
  let over = false;
  let begun = '';                        // the first part of a line

  function end(reason) {
    if (over) return;
    over = true;
    clearInterval(ticking);
    child.kill('SIGKILL');
    ended(reason);
    waiting?.reject(new Error(reason));
  }
  function hear(line) {
    let answer;
    try {
      answer = JSON.parse(line);
    } catch (e) { return end('rules'); }
    if (typeof answer?.end === 'string') return end(answer.end);
    if (!waiting) return end('rules');
    const { resolve } = waiting;
    waiting = null;
    clearInterval(ticking);
    resolve(answer);
  }
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', piece => {
    const lines = (begun + piece).split('\n');
    begun = lines.pop();
    for (const line of [...lines, begun]) if (line.length > (waiting?.longest ?? 0) + 100) return end('rules');
    lines.forEach(hear);
  });
  child.stdin.on('error', () => {});     // it has just ended, and that is heard below
  child.on('error', () => {
    if (!child.pid) end('untried');
  });
  child.on('close', () => end('ended'));

  /** Gives up after so many ticks. */
  function beginTicking(patience) {
    let left = patience;
    let last = performance.now();
    ticking = setInterval(() => {
      const now = performance.now();
      left -= now - last > LATE_MS ? LATE_COUNTS : 1;
      last = now;
      if (left <= 0) end('endless');
    }, TICK_MS);
  }
  function ask(question, { patience_s, longest }) {
    return new Promise((resolve, reject) => {
      if (over) return reject(new Error('over'));
      waiting = { resolve, reject, longest };
      beginTicking(patience_s * 1000 / TICK_MS);
      child.stdin.write(JSON.stringify(question) + '\n');
    });
  }
  let line = Promise.resolve();
  return {
    end,
    /** Resolves to the answer, an object. `patience_s` is how long it may take, `longest` how many signs it
     * may have. */
    ask(question, limits) {
      const mine = line.then(() => ask(question, limits));
      line = mine.catch(() => {});
      return mine;
    },
  };
}
