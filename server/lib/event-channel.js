/* The event channel: the one way by which something goes from the server to the pages by itself
 * (docs/contracts/http.md, "What comes by itself"). Its other end is frontend/data/event-channel.js.
 * What a topic says is up to whoever opens it (openTopic); here a message is only some bytes.
 *
 * It is one answer that goes on and on, in pieces, whatever a page wants, for a browser has
 * only six connections to a server. Of each topic only the newest message counts. A page that is
 * slow gets fewer of them and never an old one. A page that cannot get them piece by piece asks
 * for the newest again and again.
 */
import { now } from '../../shared/node/clock.js';
import { USUAL_RATE } from '../../shared/frame-rate.js';
import { KINDS, messageOf } from '../../shared/event-messages.js';
import { Refused } from './http.js';
import { openPresence } from './presence.js';

const MOST_VIEWERS = 32;                 // answers at a time, in the whole home
const EARLY_S = 0.005;                   // they do not come evenly: so much too early is on time
const ALIVE_MS = 4000;                   // so often something comes in any case, and the page knows that all is well
/** Nobody learns that a phone has gone out of the Wi-Fi, least of all through a proxy. So an answer ends after a while,
 * and a page that is still there has begun the next one before (frontend/data/event-channel.js). */
const LONGEST_S = 60;
const LEAVES_MS = 2000;                  // so long the last pieces may take
const ASKS_AGAIN_MS = 5000;              // a page that asks for one after the other does so within that

/** `newest()` is the message for a page that comes new, null if there is none. `changed()` is called when a page has come
 * or gone. The last message always says how things are, also when they have come to rest: the page keeps it for whoever
 * wants to know it later. */
export function openTopic({ newest, changed = () => {} }) {
  const watchers = new Set();
  let asking = null;                     // the timer, while a page asks for one after the other
  return {
    offer(message) {
      for (const tell of watchers) tell(message);
    },
    /** The newest message, for a page that asks for one after the other. Until it should have asked again it counts. */
    ask() {
      clearTimeout(asking);
      asking = setTimeout(() => {
        asking = null;
        changed();
      }, ASKS_AGAIN_MS);
      asking.unref?.();
      changed();
      return newest();
    },
    /** `tell(message)` gets all of them from now on, first the newest. Returns what ends that. */
    watch(tell) {
      watchers.add(tell);
      changed();
      const message = newest();
      if (message) tell(message);
      return () => {
        watchers.delete(tell);
        changed();
      };
    },
    /** How many want it: without any nothing needs to be made. */
    count: () => watchers.size + (asking ? 1 : 0),
  };
}

/** One page. `send(bytes, done)` hands messages to the network and calls done() when that has taken them; `over()`
 * is called when it has lasted long enough. */
function openViewer({ topics, fps, clock, send, over }) {
  /** For each topic the newest message that has not been sent, and when the next one may be. */
  const waiting = topics.map(() => ({ message: null, nextAt: -Infinity }));
  const began = clock();
  let isBusy = false;                    // what came before is still on its way out
  let timer = null;
  let isClosed = false;                  // nothing may come after the end

  function write(messages) {
    isBusy = true;
    send(Buffer.concat(messages), () => {
      isBusy = false;
      pass();
    });
  }
  function take(one, time) {
    const { message } = one;
    one.message = null;
    one.nextAt = Math.max(one.nextAt, time - 1 / fps) + 1 / fps;
    return message;
  }
  function pass() {
    clearTimeout(timer);
    const all = waiting.filter(({ message }) => message);
    if (!all.length || isBusy || isClosed) return;
    const time = clock(), due = all.filter(({ nextAt }) => nextAt - EARLY_S <= time);
    if (due.length) write(due.map(one => take(one, time)));
    else timer = setTimeout(pass, 1000 * (Math.min(...all.map(({ nextAt }) => nextAt)) - EARLY_S - time));
  }
  const aliveNow = () => messageOf({ kind: KINDS.alive, made_s: clock() });
  const looking = setInterval(() => {
    if (clock() - began > LONGEST_S - ALIVE_MS / 1000) over();
    else if (!isBusy) write([aliveNow()]);
  }, ALIVE_MS);
  // So the page knows at once that they come through piece by piece.
  write([aliveNow()]);
  const ends = topics.map((topic, i) => topic.watch(message => {
    waiting[i].message = message;
    pass();
  }));
  return {
    close() {
      isClosed = true;
      clearTimeout(timer);
      clearInterval(looking);
      for (const end of ends) end();
    },
  };
}

export function openEventChannel({ clock = now } = {}) {
  const viewers = new Map();             // the answer to each page -> its viewer
  const presence = openPresence({ clock });
  const close = res => {
    viewers.get(res)?.close();
    viewers.delete(res);
  };
  /** Its topics are let go at once, also if the page is gone and never takes the end. */
  function end(res) {
    close(res);
    res.end();
    setTimeout(() => res.destroy(), LEAVES_MS).unref?.();
  }
  function begin(res, { topics, fps, who }) {
    const send = (bytes, done) => res.write(bytes, done);
    const viewer = openViewer({ topics, fps, clock, send, over: () => end(res) });
    const disconnect = who === null ? () => {} : presence.connect(who, () => end(res));
    viewers.set(res, {
      close() {
        viewer.close();
        disconnect();
      },
    });
    res.on('close', () => close(res));
  }
  return {
    /** The answer to a page: only the newest message of each topic, or { begin(res) }, which writes them into an answer
     * without an end, `fps` of each a second at most, until the page goes away. `who` it is, if it says so. */
    watch({ topics, fps = USUAL_RATE, isOne = false, who = null }) {
      if (who !== null) presence.hear(who);
      if (isOne) {
        return Buffer.concat([messageOf({ kind: KINDS.alive, made_s: clock() }), ...topics.map(topic => topic.ask()).filter(Boolean)]);
      }
      if (viewers.size >= MOST_VIEWERS) throw new Refused(429, 'too many');
      return { begin: res => begin(res, { topics, fps, who }) };
    },
    /** Ends all of them; a page that still may asks again. */
    closeAll() {
      for (const res of [...viewers.keys()]) end(res);
    },
    count: () => viewers.size,
    /** Who is there (presence.js). */
    presence,
  };
}
