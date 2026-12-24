/* A closed box with an effect in it: a frame that belongs to nobody, with a
 * worker inside (frame.html says why that is safe). One box holds one version of
 * the code. It is thrown away when there is another one, or when it does not
 * answer in time.
 */
import { refusal } from '../../shared/reasons.js';
import { readEffect, readFrames, readProblem } from '../../shared/sandbox-answers.js';
import { HELPERS, EFFECT_HOST, readSandboxFiles } from '../../effects/engine/sandbox-files.js';
import { fromServer } from './program-file.js';

export const FPS = 30;
const TICK_MS = 250;
/** In ticks: how long an answer may take. The first is only about our own library, on a slow phone. */
const PATIENCE = { library: 60, code: 10, frames: 10 };
/** A tick that comes so late says that the page itself is busy: then it counts only in part. */
const LATE_MS = 2 * TICK_MS;
const LATE_COUNTS = 0.25;
/** A worker with nothing to do answers within this time, unless the device is busy with other things.
 * Then the code gets the same time once more, not longer: it may be eating memory. */
const BREATH_MS = 250;
/** In ticks: a frame that cannot even say how long that took will never answer. */
const LONGEST_BREATH = 40;
const LOADING_MS = 15000;
let library = null;

/** An error with what is wrong as its `problem` (shared/sandbox-answers.js). */
const failure = problem => Object.assign(new Error(problem.message || problem.reason), { problem });

function openFrame() {
  const frame = document.createElement('iframe');
  // Nothing else may ever stand here: "allow-same-origin" would open every door.
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  frame.tabIndex = -1;
  frame.className = 'sandbox';
  frame.setAttribute('aria-hidden', 'true');
  frame.src = new URL('frame.html', import.meta.url).href;
  return frame;
}

/** Starts `code` for a tree: { layout, leds, ready, frames, close }. `leds` is how many LEDs
 * each string has, `beside` the files it may import: [{ name, text }], each after those it
 * needs itself. What goes wrong is an error with a `problem`. */
export function openBox(code, layout, { leds, beside = [], patience = PATIENCE }) {
  const total = leds.reduce((sum, n) => sum + n, 0);
  const frame = openFrame();
  const { port1: port, port2: theirs } = new MessageChannel();
  let waiting = null; // the question without an answer: { resolve, reject, read }
  let closed = false;
  let timer = 0;
  let breathed = null; // called with how long an idle worker took

  function settle(how, value) {
    const question = waiting;
    waiting = null;
    clearInterval(timer);
    question?.[how](value);
  }
  function close(why = 'closed') {
    if (closed) return;
    closed = true;
    port.close();
    frame.remove();
    settle('reject', failure(why === 'closed' ? { reason: why } : refusal(why).known));
  }
  port.onmessage = ({ data }) => {
    if (typeof data?.breath === 'number') return breathed?.(data.breath);
    if (!waiting) return close('rules');
    try {
      const { problem = null } = data ?? {};
      if (problem !== null) return settle('reject', failure(readProblem(problem)));
      settle('resolve', waiting.read(data));
    } catch (e) {
      if (e.known?.reason === 'rules') return close('rules');
      settle('reject', failure(e.known ?? { message: e.message }));
    }
  };
  /** Closes the box if no answer comes in so many ticks. Only time in which one could have come counts:
   * not while the page is out of sight or sleeps, and little of that in which it is busy itself. And before
   * it is over we ask whether the device has time for anybody: on a slow phone the code may only wait for its turn. */
  function beginTicking(ticks) {
    let left = ticks;
    let last = performance.now();
    let again = false;
    let breathless = 0; // ticks since the frame was asked for the time of an idle worker
    breathed = null;
    function decide(breath_ms) {
      breathed = null;
      if (again || breath_ms < BREATH_MS) return close('endless');
      again = true;
      left = ticks;
    }
    timer = setInterval(() => {
      const now = performance.now();
      const isLate = now - last > LATE_MS;
      last = now;
      if (document.hidden) return;
      if (breathed) {
        breathless++;
        if (breathless > LONGEST_BREATH) close('endless');
        return;
      }
      breathless = 0;
      left -= isLate ? LATE_COUNTS : 1;
      if (left >= 0) return;
      breathed = decide;
      port.postMessage({ breathe: true });
    }, TICK_MS);
  }
  function ask(message, read, ticks) {
    if (closed) return Promise.reject(failure({ reason: 'closed' }));
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject, read };
      beginTicking(ticks);
      port.postMessage(message);
    });
  }
  let line = Promise.resolve();
  /** One question after the other. */
  function queue(question) {
    const answer = line.then(question);
    line = answer.catch(() => {});
    return answer;
  }

  const loaded = new Promise((resolve, reject) => {
    // It has happened after code that ate all the memory: the browser never opened the next frame.
    const late = setTimeout(() => reject(failure({ library: true, message: 'the frame does not open' })), LOADING_MS);
    frame.onload = () => {
      clearTimeout(late);
      frame.onload = null;
      frame.contentWindow.postMessage('', '*', [theirs]);
      resolve();
    };
  });
  loaded.catch(() => {}); // start() hears of it
  document.body.append(frame);

  async function start() {
    library ??= readSandboxFiles(fromServer).catch(e => {
      library = null;
      throw e;
    });
    const [files] = await Promise.all([library, loaded]);
    const all = { files, helpers: HELPERS, host: EFFECT_HOST, code, beside, question: { layout, bytes: 0 } };
    try {
      await ask(all, () => {}, patience.library);
    } catch (e) {
      // Whatever is wrong now, it is not the code: it has not been touched yet.
      if (e.problem && e.problem.reason !== 'closed') e.problem = { library: true, message: e.problem.message };
      throw e;
    }
    return ask({ question: { start: true, bytes: 0 } }, ({ told }) => readEffect(told), patience.code);
  }
  return {
    layout,
    leds,
    /** Resolves to what the code exports: { mood, sound, defaults, titles, stories }. */
    ready: queue(start),
    /** `count` pictures of the whole tree from picture `from` on (30 a second), one after the other: { frames, ms }.
     * `to` is the sound they move to (effects/engine/effect-host.js); without it that is the made-up rhythm. */
    frames: (from, count, params, { to } = {}) =>
      queue(() => {
        const bytes = 3 * total * count;
        const question = { from, count, params, fps: FPS, bytes, to };
        return ask({ question }, data => readFrames(data, bytes), patience.frames);
      }),
    close: () => close(),
    get closed() {
      return closed;
    },
  };
}
