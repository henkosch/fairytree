/* Time that only ever runs forward. The computer's own clock is corrected now
 * and then, and a Raspberry Pi starts with a wrong one, so nothing on the tree
 * follows it. All processes of a computer read the same seconds here, which is
 * how the strings stay in step.
 */
export const now = () => Number(process.hrtime.bigint()) / 1e9;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const SPARE_MS = process.platform === 'win32' ? 16 : 3;
/** Wait until the deadline: a timer for most of it, then a few short
 * yields, because Windows timers can be 15 ms late. */
export async function until(deadline) {
  const wait = (deadline - now()) * 1000;
  if (wait > SPARE_MS + 1) await sleep(wait - SPARE_MS);
  do await new Promise(r => setImmediate(r)); while (now() < deadline);
}
