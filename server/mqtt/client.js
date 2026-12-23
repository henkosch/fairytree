/* Stays connected to an MQTT broker: when a connection ends, there is another one after a pause that grows. A broker
 * may be away for hours. That is one line in the log, and nobody else notices.
 */
import { WHY, openConnection } from './connection.js';

export { WHY };
/** The broker lets us in, and the connection ends at once, again and again. */
export const SHORT = 'short';
/** The broker lets us in, but not hear what we asked for. */
export const DEAF = 'deaf';
/** Nobody could tell us where a broker is. */
export const NOWHERE = 'nowhere';

/** `answer_s`, `keepAlive_s`: see connection.js. The pauses between two connections grow from `first_s` to
 * `longest_s`, and begin anew after one that held for `steady_s`. */
export const USUAL_PACE = { answer_s: 10, keepAlive_s: 60, first_s: 1, longest_s: 120, steady_s: 10 };

/**
 * findBroker() resolves to `to` for openConnection (connection.js), or to null. Asked before every connection
 * about        as there
 * onReady()    there is a connection, and the broker knows nothing of us yet: everything has to be said
 * onMessage({ topic, text, isRetained })
 * say(what)    'connected', or why not: only when it is something else than the last time, for the log
 */
export function openClient(findBroker, about, { pace = USUAL_PACE, onReady, onMessage, say }) {
  let connection = null, isConnected = false, isClosed = false;
  let why = null;                        // there is no connection, or not quite the right one
  let pause_s = pace.first_s;
  let again = null, steady = null;       // timers
  let said = null;

  function sayNews(what) {
    if (what === said) return;
    said = what;
    say(what);
  }
  function ready({ mayHear }) {
    isConnected = true;
    why = mayHear ? null : DEAF;
    // Nobody wants to read of a connection that is gone again in a moment.
    steady = setTimeout(() => {
      steady = null;
      pause_s = pace.first_s;
      sayNews(why ?? 'connected');
    }, 1000 * pace.steady_s);
    onReady();
  }
  function ended(reason) {
    const wasShort = isConnected && steady !== null;
    clearTimeout(steady);
    steady = null;
    isConnected = false;
    connection = null;
    why = wasShort ? SHORT : reason;
    sayNews(why);
    again = setTimeout(connect, 1000 * pause_s);
    pause_s = Math.min(pace.longest_s, 2 * pause_s);
  }
  async function connect() {
    const to = await findBroker();
    if (isClosed) return;
    if (!to) return ended(NOWHERE);
    try {
      connection = openConnection(to, about, { pace, onReady: ready, onMessage, onEnd: ended });
    } catch (e) {
      // The authorities we were given are no certificates.
      ended(WHY.CERTIFICATE);
    }
  }
  connect();

  return {
    /** { isConnected, why }: `why` not, or null as long as nobody knows. */
    state: () => ({ isConnected, why }),
    /** False if it could not be said. */
    publish: (topic, text, how) => !!connection?.publish(topic, text, how),
    /** Resolves when the broker was told, if there is one. */
    async close() {
      if (isClosed) return;
      isClosed = true;
      clearTimeout(again);
      clearTimeout(steady);
      isConnected = false;
      await connection?.close();
    },
  };
}
