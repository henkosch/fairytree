/* Tries an effect somebody wrote before it may go anywhere near the tree. It is
 * a process of its own: whatever the effect does (an error, no end, too slow),
 * nothing else notices. The server starts it (server/own-effects.js), sends
 *   { code, layouts }           is it any good?
 *   { code, layouts, params }   does it flash with these settings?
 * on each of these layouts, one for each tree of the home,
 * and says { alive: true } every second as long as it is getting on. It answers { good: { mood, defaults, titles, stories, flashes } }, { flashes }
 * or { problem: { message, file, line } }.
 */
import { drawing, find, flashes, load, loadOwn, placeOf, pointsOf } from './effects.js';

const FPS = 30, SLOWEST_MS = 25;             // of the 33 ms a frame has. In time of the processor: a busy computer is not the effect's fault
const SECONDS = 30, SECONDS_TUNING = 15;

/** Throws if a frame is not one whole [r, g, b] for each LED. */
function look(frame, leds, t) {
  if (!Array.isArray(frame) || frame.length !== leds) throw new Error(`colors() must return ${leds} colours for this string, one for each LED; it returned ${Array.isArray(frame) ? frame.length : typeof frame}`);
  const wrong = frame.findIndex(px => !(Array.isArray(px) && px.length === 3 && px.every(v => Number.isInteger(v) && v >= 0 && v <= 255)));
  if (wrong >= 0) throw new Error(`LED ${wrong} at ${t.toFixed(2)} s is ${JSON.stringify(frame[wrong])}; whole numbers from 0 to 255 are needed (settle() makes them)`);
}
async function check(code, layout) {
  await load(layout);
  const { effect, titles, stories } = await loadOwn(code);
  let lit = false, frames = 0, rested = performance.now();
  const began = process.cpuUsage();
  for (let n = 1; pointsOf(n); n++) {
    const draw = drawing(code.id, {}, n);
    // Two seconds of every frame, then a quarter of an hour in steps.
    for (let t = 0; t < 900; t += t < 2 ? 1 / FPS : 7.7) {
      const frame = draw(t);
      frames++;
      look(frame, pointsOf(n), t);
      lit ||= frame.some(px => Math.max(...px) > 20);
      if (performance.now() - rested > 200) { await new Promise(r => setImmediate(r)); rested = performance.now(); }      // so it can say that it is alive
    }
  }
  if (!lit) throw new Error('it stays dark');
  const { user, system } = process.cpuUsage(began), each = (user + system) / 1000 / frames;
  if (each > SLOWEST_MS) throw Object.assign(new Error(`it needs ${each.toFixed(0)} ms for a frame on this computer; more than ${SLOWEST_MS} is too slow for the tree`), { passing: true });
  return { good: { mood: effect.mood, defaults: effect.defaults, titles, stories, flashes: await flashes(code.id, {}, SECONDS) } };
}
async function measure(code, layout, params) {
  await load(layout);
  await loadOwn(code);
  return { flashes: await flashes(code.id, { ...find(code.id).params, ...params }, SECONDS_TUNING) };
}
/** One mistake on any of the trees is an error, and what flashes on any of them flashes. */
async function everywhere({ code, layouts, params }) {
  let answer, flashing = false;
  for (const layout of layouts) {
    answer = await (params ? measure(code, layout, params) : check(code, layout));
    flashing ||= (answer.good ?? answer).flashes;
  }
  (answer.good ?? answer).flashes = flashing;
  return answer;
}

process.on('disconnect', () => process.exit());
process.once('message', async task => {
  let answer;
  setInterval(() => process.send({ alive: true }), 1000);
  try { answer = await everywhere(task); } catch (e) { answer = { passing: !!e?.passing, problem: { message: String(e?.message ?? e).split('\n')[0], file: task.code.file, ...placeOf(e, task.code) } }; }
  process.send(answer, () => process.exit());
});
