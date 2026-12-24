/* What the microphone devices in the home say, for the meter on the page: one sees there
 * whether anything comes at all, whichever tree follows it, and also before one does. It is
 * what they send, how strong 16 bands of pitches are (microphone-devices.js), and nothing is made
 * of it here.
 *
 * Devices are heard for it only while a page shows the meter. Nothing is kept.
 */
import { now } from '../../shared/node/clock.js';
import { KINDS, messageOf } from '../../shared/messages.js';
import { openTopic } from '../lib/message-stream.js';

/** Messages a second: a bar that jumps needs no more. */
const RATE = 20;
const SILENT_S = 0.5;                    // a device says something every 20 to 25 ms; the Wi-Fi may hold its breath
const ASKED_S = 5;                       // a page that asks for one after the other asks again within that

export function openSoundTopic({ microphones, clock = now }) {
  const heard = new Map();               // since the last message, by its id: { device, bands }, the strongest of each
  const soundOf = devices => (
    messageOf({ kind: KINDS.sound, made_s: clock(), bytes: new TextEncoder().encode(JSON.stringify(devices)) })
  );
  let latest = null, latestAt = -Infinity;           // the last message, and when that was
  let stopListening = null, timer = null;
  let askedAt = -Infinity;
  const topic = openTopic({
    // Also if nobody speaks: then the page knows that it is not the connection.
    newest: () => latest ?? soundOf([]),
    changed: follow,
    asked() {
      askedAt = clock();
      follow();
    },
  });

  function hear({ bands }, device) {
    const before = heard.get(device.id)?.bands;
    heard.set(device.id, { device, bands: before ? bands.map((band, i) => Math.max(band, before[i])) : bands });
  }
  function tell() {
    if (!heard.size) {
      if (clock() - latestAt > SILENT_S) latest = null;
      follow();
      return;
    }
    latest = soundOf([...heard.values()].map(({ device: { id, name, isOurs, address }, bands }) => (
      { id, name, ours: isOurs, address, bands: [...bands] }
    )));
    latestAt = clock();
    heard.clear();
    topic.offer(latest);
  }
  /** Hears them as long as somebody looks. */
  function follow() {
    const isWanted = topic.count() > 0 || clock() - askedAt < ASKED_S;
    if (isWanted === !!stopListening) return;
    if (isWanted) {
      stopListening = microphones.listenToAll(hear);
      timer = setInterval(tell, 1000 / RATE);
    } else close();
  }
  function close() {
    clearInterval(timer);
    stopListening?.();
    stopListening = latest = null;
    heard.clear();
  }
  return { ...topic, close };
}
