/* While somebody moves something, others see where it is: not every little step of it, but at most as many a second as
 * asked for, one after the other, and always the newest. So nothing piles up on a slow network, and the last one arrives
 * in any case.
 */
const MOST_TRIES = 3;                    // for the last one, if nobody answers
const AGAIN_MS = 300;

const pause = ms => new Promise(done => setTimeout(done, ms));

/** `send(value)` resolves when it has arrived, or fails, with `refused` if it was not wanted. `every_ms()` is the least
 * time from one to the next. */
export function openSampler({ send, every_ms }) {
  let next = null;                       // { value } that waits
  let last = null;                       // { value } that came last: the same once more is nothing new
  let sending = null;                    // a promise, as long as something waits or is on its way
  let trouble = null;                    // the error that ended it: until it begins anew nothing goes any more
  let due = 0;                           // when the next one may go
  let tries = 0;

  async function sendNext() {
    if (due > performance.now()) await pause(due - performance.now());
    const one = next;
    next = null;
    // A timer is always a little late. That is made up for, or it would be fewer than asked for.
    const now = performance.now(), each = every_ms();
    due = each + (now - due < each ? due : now);
    try {
      await send(one.value);
      tries = 0;
    } catch (e) {
      if (e.refused || ++tries >= MOST_TRIES) {
        trouble = e;
        next = null;
        return;
      }
      await pause(AGAIN_MS);
      next ??= one;
    }
  }
  async function sendAll() {
    while (next) await sendNext();
    sending = null;
  }
  return {
    offer(value) {
      if (trouble || value === last?.value) return;
      next = last = { value };
      sending ??= sendAll();
    },
    /** Resolves when the last one has arrived, to null, or to the error that ended it. Then it begins anew. */
    async finish() {
      await sending;
      const why = trouble;
      last = trouble = null;
      tries = 0;
      return why;
    },
  };
}
