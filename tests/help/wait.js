/* Waiting in tests. Never without an end: who waits in vain is told for what. */

export const pause = ms => new Promise(done => setTimeout(done, ms));

/** Lets everything run that is only waiting for its turn. */
export const settled = () => pause(20);

/**
 * Asks until the answer is truthy, and returns that answer. `ask` may be async.
 * @param {string} what  what the test waits for, for the message
 * @param {() => any} ask
 * @param {number} [longest_ms]  a busy computer is slow, so better too long
 * @param {() => string} [seen]  what there was instead, for the message
 */
export async function eventually(what, ask, longest_ms = 60000, seen = null) {
  const began = performance.now();
  for (;;) {
    const answer = await ask();
    if (answer) return answer;
    if (performance.now() - began > longest_ms) {
      throw new Error(`waited ${longest_ms / 1000} s in vain: ${what}${seen ? `\n${seen()}` : ''}`);
    }
    await pause(10);
  }
}

/** How many ms something takes. */
export async function timed(action) {
  const began = performance.now();
  await action();
  return performance.now() - began;
}
