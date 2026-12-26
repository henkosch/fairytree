/* The devices that play the music of a light show: pages that somebody has switched to it (frontend/panels/light-shows/).
 * Each says whether it has the song, how much too late its loudspeaker is, and how loud it plays, whenever that has
 * changed. The last two belong to the device and are kept there. Somebody else may set them, too: whoever has measured
 * them, or stands where all of them are heard. Whether a device is still there the event channel knows (lib/presence.js).
 *
 * To measure them they beep one after the other, each when it is its turn.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { now } from '../../shared/node/clock.js';
import { need } from '../lib/http.js';
import { openPresence } from '../lib/presence.js';

/** A show does not wait for the song of one that has said nothing for so long, though it may still be there. */
const SILENT_S = 12;
const MOST = 32;
/** Beeping: when it begins, how long each has, and how often each comes. */
const SOON_S = 2, TURN_S = 1.5, ROUNDS = 3;

const settingsIn = one => (one ? { delay_s: one.delay_s, volume: one.volume } : {});

/** `changed()` is called when there is something new to tell. In `presence` they have the same ids. */
export function openListeners({ changed, clock = now, presence = openPresence({ clock }) }) {
  /** By their ids: { id, name, ready, delay_s, volume, wanted: { number, delay_s, volume } or null }. */
  const listeners = new Map();
  /** Counts what was set from elsewhere. A page that was there before a restart must not know the next number already. */
  let count = randomInt(2 ** 40);
  let measuring = null;                  // { id, starts_s, turn_s, order }
  let isOver = null;

  const unlisten = presence.listen(who => listeners.delete(who) && changed());
  const isWaitedFor = ({ id }) => presence.silent_s(id) <= SILENT_S;

  return {
    /** For the pages. */
    state: () => ({ listeners: [...listeners.values()], measuring }),
    count: () => listeners.size,
    /** A device says how it is: `ready` is the key of the song that it has, or null, and `seen` the number of the last
     * change from elsewhere it knows. */
    hear({ id, name, ready = null, delay_s = 0, volume = 1, seen = 0 }) {
      const before = listeners.get(id) ?? null;
      need(before || listeners.size < MOST, 429, 'too many');
      presence.hear(id);
      const wanted = before?.wanted && before.wanted.number !== seen ? before.wanted : null;
      const next = { id, name, ready, delay_s, volume, ...settingsIn(wanted), wanted };
      listeners.set(id, next);
      if (JSON.stringify(before) !== JSON.stringify(next)) changed();
    },
    /** Whether all of them have this song, as far as they are heard of. */
    areReady: song => [...listeners.values()].filter(isWaitedFor).every(({ ready }) => ready === song),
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
      unlisten();
      clearTimeout(isOver);
    },
  };
}
