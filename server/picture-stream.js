/* What covers the show on the real tree, for the pages that are open: pictures that go
 * with music, whoever has drawn them, and those of another light program. No page could
 * draw them itself, so it gets each as it was handed to the players (keeper.js).
 *
 * It is one answer that never ends, in pieces (docs/contracts/http.md, "The pictures on
 * the tree"). Without a page nothing is made and nothing is kept but the newest picture.
 * A page that is slow gets fewer of them and never an old one.
 */
import { now } from '../common/clock.js';
import { USUAL_RATE } from '../web/shared/frame-rate.js';
import { KINDS, messageOf } from '../web/shared/picture-messages.js';
import { AnswerInPieces, Refused } from './http.js';

const MOST_VIEWERS = 16;                 // pages at one tree
const EARLY_S = 0.005;                   // pictures do not come evenly: so much too early is on time
const ALIVE_MS = 4000;                   // so often something comes in any case, and the page knows that all is well
const LOST_END_S = 1.5;                  // so slowly pictures fade whose end nobody saw
const STUCK_S = 15;                      // the page took nothing for so long: it is gone

/** One page. `send(message, done)` hands a message to the network and calls done() when that has taken it. */
function openViewer({ fps, clock, send, gone }) {
  let next = null;                       // the newest message that has not been sent
  let nextAt = -Infinity;                // no picture before that
  let sentAt = clock();
  let isBusy = false;                    // the one before is still on its way out
  let timer = null;
  let isClosed = false;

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
    if (!next || isBusy || isClosed) return;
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
      isClosed = true;
      clearTimeout(timer);
      clearInterval(looking);
    },
  };
}

export function openPictureStream({ clock = now } = {}) {
  const viewers = new Map();             // the answer of each page -> its viewer
  let last = null;                       // what covers the show now: { parts, made_s }

  const pictureOf = ({ parts, made_s }) => messageOf({
    kind: KINDS.picture, made_s, bytes: Buffer.concat(parts.map(({ rgb }) => Buffer.from(rgb, 'base64'))),
  });
  function offerAll(message) {
    for (const viewer of viewers.values()) viewer.offer(message);
  }
  /** For a page that asks for them one by one. */
  const newest = () => (last ? pictureOf(last) : messageOf({ kind: KINDS.nothing, made_s: clock() }));
  function begin(res, fps) {
    const end = () => {
      viewers.get(res)?.close();
      viewers.delete(res);
    };
    const viewer = openViewer({ fps, clock, send: (message, done) => res.write(message, done), gone: () => res.destroy() });
    viewers.set(res, viewer);
    res.on('close', end);
    // Without one the page is told so: it may still show the last one of before, from another connection or another
    // server, and the end of that got lost.
    viewer.offer(last ? pictureOf(last) : messageOf({ kind: KINDS.end, made_s: clock(), rest_s: 0, fade_s: LOST_END_S }));
  }
  return {
    /** What the players of this tree get: `parts`, for each string { rgb }, or `end`, { rest_s, fade_s }. */
    hear({ parts, end }) {
      last = parts ? { parts, made_s: clock() } : null;
      if (viewers.size) offerAll(parts ? pictureOf(last) : messageOf({ kind: KINDS.end, made_s: clock(), ...end }));
    },
    /** The answer to a page: `fps` pictures a second at most, or only the newest one. */
    watch({ fps = USUAL_RATE, isOne = false }) {
      if (isOne) return newest();
      if (viewers.size >= MOST_VIEWERS) throw new Refused(429, 'too many');
      return new AnswerInPieces(res => begin(res, fps));
    },
    /** Ends all of them; a page that still may asks again. */
    closeAll() {
      for (const [res, viewer] of viewers) {
        viewer.close();                  // nothing may come after the end
        res.end();
      }
      viewers.clear();
    },
    count: () => viewers.size,
  };
}
