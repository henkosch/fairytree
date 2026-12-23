/* What the microphone devices in the home say, for the meter on the page: one sees there
 * whether anything comes at all, whichever tree follows it, and also before one does. It is
 * what they send, how strong 16 bands of pitches are (sound-port.js), and nothing is made
 * of it here.
 *
 * Devices are heard for it only while a page shows the meter. Nothing is kept.
 */
import { now } from '../common/clock.js';
import { KINDS, messageOf } from '../web/shared/picture-messages.js';
import { openMessageStream } from './message-stream.js';

/** Messages a second: a bar that jumps needs no more. */
export const METER_RATE = 20;
const SILENT_S = 0.5;                    // a device says something every 20 to 25 ms; the Wi-Fi may hold its breath
const ASKED_S = 5;                       // a page that asks for one after the other asks again within that

export function openSoundMeter({ soundPort, clock = now }) {
  const heard = new Map();               // since the last message, by its id: { device, bands }, the strongest of each
  let latest = null, latestAt = -Infinity;           // the last message, and when that was
  let stopListening = null, timer = null;
  let askedAt = -Infinity;
  const stream = openMessageStream({ clock, current: () => latest, changed: follow });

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
    const devices = [...heard.values()].map(({ device: { id, name, isOurs, address }, bands }) => (
      { id, name, ours: isOurs, address, bands: [...bands] }
    ));
    heard.clear();
    latest = messageOf({ kind: KINDS.sound, made_s: clock(), bytes: new TextEncoder().encode(JSON.stringify(devices)) });
    latestAt = clock();
    stream.offer(latest);
  }
  /** Hears them as long as somebody looks. */
  function follow() {
    const isWanted = stream.count() > 0 || clock() - askedAt < ASKED_S;
    if (isWanted === !!stopListening) return;
    if (isWanted) {
      stopListening = soundPort.listenToAll(hear);
      timer = setInterval(tell, 1000 / METER_RATE);
    } else stop();
  }
  function stop() {
    clearInterval(timer);
    stopListening?.();
    stopListening = latest = null;
    heard.clear();
  }
  return {
    /** The answer to a page (message-stream.js). */
    watch({ fps = METER_RATE, isOne = false }) {
      if (isOne) askedAt = clock();
      follow();
      return stream.watch({ fps, isOne });
    },
    closeAll: stream.closeAll,
    close() {
      stream.closeAll();
      stop();
    },
  };
}
