/* Messages for the pages that are open, some many times a second: what is on the lights
 * (picture-stream.js), and what the microphones hear (sound-meter.js). It is one answer
 * that never ends, in pieces (docs/contracts/http.md, "The pictures on
 * the tree").
 *
 * Only the newest message counts. A page that is slow gets fewer of them and never an old
 * one, and a page that cannot get them piece by piece asks for the newest again and again.
 */
import { USUAL_RATE } from '../web/shared/frame-rate.js';
import { KINDS, messageOf } from '../web/shared/picture-messages.js';
import { AnswerInPieces, Refused } from './http.js';

const MOST_VIEWERS = 16;                 // pages at one stream
const EARLY_S = 0.005;                   // they do not come evenly: so much too early is on time
const ALIVE_MS = 4000;                   // so often something comes in any case, and the page knows that all is well
const STUCK_S = 15;                      // the page took nothing for so long: it is gone

/** One page. `send(message, done)` hands a message to the network and calls done() when that has taken it. */
function openViewer({ fps, clock, send, gone }) {
  let next = null;                       // the newest message that has not been sent
  let nextAt = -Infinity;                // none before that
  let sentAt = clock();
  let isBusy = false;                    // the one before is still on its way out
  let timer = null;

  function write(message) {
    isBusy = true;
    sentAt = clock();
    send(message, () => {
      isBusy = false;
      pass();
    });
  }
  function pass() {
    clearTimeout(timer);
    if (!next || isBusy) return;
    const time = clock(), wait_s = nextAt - EARLY_S - time;
    if (wait_s > 0) {
      timer = setTimeout(pass, 1000 * wait_s);
      return;
    }
    nextAt = Math.max(nextAt, time - 1 / fps) + 1 / fps;
    const message = next;
    next = null;
    write(message);
  }
  const looking = setInterval(() => {
    if (!isBusy) write(messageOf({ kind: KINDS.alive, made_s: clock() }));
    else if (clock() - sentAt > STUCK_S) gone();
  }, ALIVE_MS);
  // So the page knows at once that they come through piece by piece.
  write(messageOf({ kind: KINDS.alive, made_s: clock() }));
  return {
    /** The newest one takes the place of any that still waits. */
    offer(message) {
      next = message;
      pass();
    },
    close() {
      clearTimeout(timer);
      clearInterval(looking);
    },
  };
}

/** `current()` is the newest message, null if there is none, and `greeting()` the one for a page that comes new, if that
 * is another one. `changed()` is called when a page has come or
 * gone. */
export function openMessageStream({ clock, current, greeting = current, changed = () => {} }) {
  const viewers = new Map();             // the answer of each page -> its viewer
  function begin(res, fps) {
    const end = () => {
      viewers.get(res)?.close();
      viewers.delete(res);
      changed();
    };
    const viewer = openViewer({ fps, clock, send: (message, done) => res.write(message, done), gone: () => res.destroy() });
    viewers.set(res, viewer);
    res.on('close', end);
    changed();
    const message = greeting();
    if (message) viewer.offer(message);
  }
  return {
    offer(message) {
      for (const viewer of viewers.values()) viewer.offer(message);
    },
    /** The answer to a page: `fps` messages a second at most, or only the newest one. */
    watch({ fps = USUAL_RATE, isOne = false }) {
      if (isOne) return current() ?? messageOf({ kind: KINDS.nothing, made_s: clock() });
      if (viewers.size >= MOST_VIEWERS) throw new Refused(429, 'too many');
      return new AnswerInPieces(res => begin(res, fps));
    },
    /** Ends all of them; a page that still may asks again. */
    closeAll() {
      for (const res of viewers.keys()) res.end();
    },
    count: () => viewers.size,
  };
}
