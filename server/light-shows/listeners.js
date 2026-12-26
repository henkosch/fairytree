/* The devices that play the music of a light show: pages that somebody has switched to it (frontend/panels/light-shows/).
 * Each says every few seconds that it is still there, whether it has the song, how much too late its loudspeaker is, and
 * how loud it plays. Both belong to the device and are kept there. Somebody else may set them, too: whoever has measured
 * them, or stands where all of them are heard.
 *
 * To measure them they beep one after the other, each when it is its turn.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { now } from '../../shared/node/clock.js';
import { need } from '../lib/http.js';

const SILENT_S = 12;                     // whoever has said nothing for so long is gone
const LOOK_MS = 2000;
const MOST = 32;
/** Beeping: when it begins, how long each has, and how often each comes. */
const SOON_S = 2, TURN_S = 1.5, ROUNDS = 3;

const settingsIn = one => (one ? { delay_s: one.delay_s, volume: one.volume } : {});

/** `changed()` is called when there is something new to tell. */
export function openListeners({ changed, clock = now }) {
  /** By their ids: { id, name, ready, delay_s, volume, wanted: { number, delay_s, volume } or null, heard }. */
  const listeners = new Map();
  /** Counts what was set from elsewhere. A page that was there before a restart must not know the next number already. */
  let count = randomInt(2 ** 40);
  let measuring = null;                  // { id, starts_s, turn_s, order }
  let timer = null, isOver = null;

  function look() {
    const gone = [...listeners.values()].filter(({ heard }) => clock() - heard > SILENT_S);
    for (const { id } of gone) listeners.delete(id);
    if (gone.length) changed();
    if (listeners.size) return;
    clearInterval(timer);
    timer = null;
  }
  const told = ({ id, name, ready, delay_s, volume, wanted }) => ({ id, name, ready, delay_s, volume, wanted });

  return {
    /** For the pages. */
    state: () => ({ listeners: [...listeners.values()].map(told), measuring }),
    count: () => listeners.size,
    /** A device says how it is: `ready` is the key of the song that it has, or null, and `seen` the number of the last
     * change from elsewhere it knows. */
    hear({ id, name, ready = null, delay_s = 0, volume = 1, seen = 0 }) {
      const before = listeners.get(id) ?? null;
      need(before || listeners.size < MOST, 429, 'too many');
      const wanted = before?.wanted && before.wanted.number !== seen ? before.wanted : null;
      const next = { id, name, ready, delay_s, volume, ...settingsIn(wanted), wanted, heard: clock() };
      listeners.set(id, next);
      timer ??= setInterval(look, LOOK_MS);
      if (!before || JSON.stringify(told(before)) !== JSON.stringify(told(next))) changed();
    },
    leave(id) {
      if (listeners.delete(id)) changed();
    },
    /** Whether all of them have this song. */
    areReady: song => [...listeners.values()].every(({ ready }) => ready === song),
    /** Sets the delay or the volume of some, or both: [{ id, delay_s, volume }]. Who is not there any more is left out. */
    set(changes) {
      for (const change of changes) {
        const listener = listeners.get(change.id);
        if (!listener) continue;
        Object.assign(listener, settingsIn({ ...listener, ...change }));
        listener.wanted = { number: ++count, ...settingsIn(listener) };
      }
      changed();
    },
    /** They beep one after the other: `order` has their ids, and each gets `turn_s` from `starts_s` on. */
    measure() {
      need(!measuring, 409, 'busy');
      need(listeners.size, 409, 'nobody listens');
      const round = [...listeners.keys()], order = Array.from({ length: ROUNDS }, () => round).flat();
      measuring = { id: randomUUID(), starts_s: clock() + SOON_S, turn_s: TURN_S, order };
      isOver = setTimeout(() => {
        measuring = null;
        changed();
      }, 1000 * (SOON_S + TURN_S * order.length));
      changed();
      return measuring;
    },
    isMeasuring: () => measuring !== null,
    close() {
      clearInterval(timer);
      clearTimeout(isOver);
    },
  };
}
