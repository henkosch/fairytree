/* A closed box with an effect in it: a frame that belongs to nobody, with a
 * worker inside (frame.html says why that is safe). One box holds one version of
 * the code. It is thrown away when there is another one, or when it does not
 * answer in time.
 */
import { refusal } from '../reasons.js';
import { readEffect, readFrames, readProblem } from './answers.js';
import { CHECK, DRAW, HELPERS, readLibrary } from './library.js';

export const FPS = 30;
const TICK_MS = 250;
/** In ticks: how long an answer may take. The first is only about our own library, on a slow phone. */
const PATIENCE = { library: 60, code: 10, frames: 10 };
let library = null;

/** Starts `code` for a tree: { leds, ready, frames, close }. `leds` is how many LEDs
 * each string has. What goes wrong is an error with `problem` (answers.js). */
export function openBox(code, layout, { leds, patience = PATIENCE }) {
  const total = leds.reduce((a, n) => a + n, 0), frame = document.createElement('iframe');
  // Nothing else may ever stand here: "allow-same-origin" would open every door.
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer'; frame.tabIndex = -1; frame.className = 'sandbox';
  frame.setAttribute('aria-hidden', 'true');
  frame.src = new URL('frame.html', import.meta.url).href;
  const { port1: port, port2: theirs } = new MessageChannel();
  let waiting = null, closed = false, timer = 0;

  const failure = problem => Object.assign(new Error(problem.message || problem.reason), { problem });
  function settle(how, value) { const now = waiting; waiting = null; clearInterval(timer); now?.[how](value); }
  function close(why = 'closed') {
    if (closed) return;
    closed = true;
    port.close(); frame.remove();
    settle('reject', failure(why === 'closed' ? { reason: why } : refusal(why).known));
  }
  port.onmessage = ({ data }) => {
    if (!waiting) return close('rules');
    try {
      if (data?.problem !== undefined) return settle('reject', failure(readProblem(data.problem)));
      settle('resolve', waiting.read(data));
    } catch (e) {
      if (e.known?.reason === 'rules') return close('rules');
      settle('reject', failure(e.known ?? { message: e.message }));
    }
  };
  function ask(message, read, ticks) {
    if (closed) return Promise.reject(failure({ reason: 'closed' }));
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject, read };
      // Counted, not measured: after the phone slept much time has passed, and nothing is wrong.
      let left = ticks;
      timer = setInterval(() => { if (--left < 0) close('endless'); }, TICK_MS);
      port.postMessage(message);
    });
  }
  let line = Promise.resolve();
  /** One question after the other. */
  const queue = f => { const mine = line.then(f); line = mine.catch(() => {}); return mine; };

  const loaded = new Promise(done => { frame.onload = () => { frame.onload = null; frame.contentWindow.postMessage('', '*', [theirs]); done(); }; });
  document.body.append(frame);
  return {
    leds,
    /** Resolves to what the code exports: { mood, defaults, titles, stories }. */
    ready: queue(async () => {
      library ??= readLibrary().catch(e => { library = null; throw e; });
      const [files] = await Promise.all([library, loaded]);
      // Whatever is wrong now, it is not the code: it has not been touched yet.
      try { await ask({ files, helpers: HELPERS, draw: DRAW, check: CHECK, code, question: { layout, bytes: 0 } }, () => {}, patience.library); }
      catch (e) { if (e.problem && e.problem.reason !== 'closed') e.problem = { library: true, message: e.problem.message }; throw e; }
      return ask({ question: { start: true, bytes: 0 } }, ({ told }) => readEffect(told), patience.code);
    }),
    /** `count` pictures of the whole tree from picture `from` on (30 a second), one after the other: { frames, ms }. */
    frames: (from, count, params) => queue(() => { const bytes = 3 * total * count; return ask({ question: { from, count, params, bytes } }, data => readFrames(data, bytes), patience.frames); }),
    close: () => close(),
    get closed() { return closed; },
  };
}
