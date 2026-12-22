/* Tries an effect somebody wrote before it may go anywhere near the tree. It is
 * a process of its own: whatever the effect does (an error, no end, too slow),
 * nothing else notices. The server starts it (server/own-effects.js), sends
 *   { code, layout }           is it any good?
 *   { code, layout, params }   does it flash with these settings?
 * and gets { good: { mood, defaults, titles, stories, flashes } }, { flashes }
 * or { problem: { message, file, line } }.
 */
import { drawing, find, flashes, load, loadOwn, placeOf, pointsOf } from './effects.js';

const FPS = 30, SLOWEST_MS = 20;             // a frame has 33 ms, on a computer that may be slower tomorrow
const SECONDS = 30, SECONDS_TUNING = 15;

/** Throws if a frame is not one whole [r, g, b] for each LED. */
function look(frame, leds, t) {
  if (!Array.isArray(frame) || frame.length !== leds) throw new Error(`colors() must return ${leds} colours for this string, one for each LED; it returned ${Array.isArray(frame) ? frame.length : typeof frame}`);
  const wrong = frame.findIndex(px => !(Array.isArray(px) && px.length === 3 && px.every(v => Number.isInteger(v) && v >= 0 && v <= 255)));
  if (wrong >= 0) throw new Error(`LED ${wrong} at ${t.toFixed(2)} s is ${JSON.stringify(frame[wrong])}; whole numbers from 0 to 255 are needed (settle() makes them)`);
}
async function check({ code, layout }) {
  await load(layout);
  const { effect, titles, stories } = await loadOwn(code), times = [];
  let lit = false;
  for (let n = 1; pointsOf(n); n++) {
    const draw = drawing(code.id, {}, n);
    // Two seconds of every frame, then a quarter of an hour in steps.
    for (let t = 0; t < 900; t += t < 2 ? 1 / FPS : 7.7) {
      const from = performance.now(), frame = draw(t);
      times.push(performance.now() - from);
      look(frame, pointsOf(n), t);
      lit ||= frame.some(px => Math.max(...px) > 20);
    }
  }
  if (!lit) throw new Error('it stays dark');
  const middle = times.sort((a, b) => a - b)[times.length >> 1];
  if (middle > SLOWEST_MS) throw new Error(`it needs ${middle.toFixed(0)} ms for a frame; more than ${SLOWEST_MS} is too slow for the tree`);
  return { good: { mood: effect.mood, defaults: effect.defaults, titles, stories, flashes: await flashes(code.id, {}, SECONDS) } };
}
async function measure({ code, layout, params }) {
  await load(layout);
  await loadOwn(code);
  return { flashes: await flashes(code.id, { ...find(code.id).params, ...params }, SECONDS_TUNING) };
}

process.on('disconnect', () => process.exit());
process.once('message', async task => {
  let answer;
  try { answer = await (task.params ? measure(task) : check(task)); } catch (e) { answer = { problem: { message: String(e?.message ?? e).split('\n')[0], file: task.code.file, ...placeOf(e, task.code) } }; }
  process.send(answer, () => process.exit());
});
