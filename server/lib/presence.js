/* Who is there: the pages that say who they are when they ask for something of the event channel
 * (event-channel.js). It is a service of the channel for everybody, so nobody needs a sign of life of their own.
 *
 * A page is there for as long as its connection is open, and a little longer: Wi-Fi has its
 * gaps, and nobody has to hear of those. An open connection proves little, for nobody says so
 * when a phone goes out of the Wi-Fi. So a page answers what comes to it, every few seconds, and
 * one that has not answered for long is gone, too.
 */
import { now } from '../../shared/node/clock.js';
import { need } from './http.js';

/** So long a page may be without a connection. */
const GRACE_S = 10;
/** A page with a connection answers every four seconds. So long it may be silent until it is gone, */
const SILENT_S = 30;
/** and so long until nobody has to wait for it any more. */
const ANSWERS_WITHIN_S = 12;
const LOOK_MS = 1000;
const MOST = 64;

export function openPresence({ clock = now } = {}) {
  /** By who it is: { connections, heard_s, alone_s }: for each connection what ends it, when it was last heard of, and
   * since when it has none. */
  const here = new Map();
  const listeners = new Set();
  let timer = null;

  function leave(who) {
    if (!here.delete(who)) return;
    for (const tell of listeners) tell(who);
    if (here.size) return;
    clearInterval(timer);
    timer = null;
  }
  function look() {
    for (const [who, { connections, heard_s, alone_s }] of here) {
      const isGone = connections.size ? clock() - heard_s > SILENT_S : clock() - alone_s > GRACE_S;
      if (!isGone) continue;
      leave(who);
      for (const end of connections) end();
    }
  }
  function startLooking() {
    const looking = setInterval(look, LOOK_MS);
    // It keeps no program from ending.
    looking.unref();
    return looking;
  }
  /** It has said something, over a connection or not. */
  function hear(who) {
    need(here.has(who) || here.size < MOST, 429, 'too many');
    if (!here.has(who)) here.set(who, { connections: new Set() });
    timer ??= startLooking();
    return Object.assign(here.get(who), { heard_s: clock(), alone_s: clock() });
  }
  return {
    hear,
    /** It has a connection, which `end()` ends. Returns what to call when that is over. */
    connect(who, end) {
      const one = hear(who);
      one.connections.add(end);
      return () => {
        one.connections.delete(end);
        one.alone_s = clock();
      };
    },
    /** It says itself that it goes: that counts at once. */
    leave,
    /** Whether it answers just now: one that does not may be back in a moment, but there is no waiting for it. */
    isAnswering: who => here.has(who) && clock() - here.get(who).heard_s <= ANSWERS_WITHIN_S,
    /** listen(tell): tell(who) when somebody is gone. Returns what ends it. */
    listen(tell) {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
  };
}
