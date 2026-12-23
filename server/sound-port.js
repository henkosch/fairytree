/* What a microphone device in the home has heard: WLED's "UDP Sound Sync", version 2,
 * which an ESP32 with WLED sends ("sound reactive"), and our own addition to the Voice PE
 * (extras/esphome/tree_music). No sound comes here, only how strong 16 bands of pitches
 * are, some fifty times a second.
 *
 * One port for the whole home, open as long as some tree wants to hear it.
 */
import { listenAtPort } from './listening.js';
import { log } from '../common/log.js';
import { now } from '../common/clock.js';
import { BAND_COUNT } from '../web/music/values.js';

/** Theirs: `audioSyncPort`, and the group in connectUDPSoundSync() (usermods/audioreactive_v1/audio_reactive.cpp). */
export const SOUND_PORT = 11988;
const GROUP = '239.0.0.1';
const MOST = 400;                        // packets a second. WLED sends 45, ours 50; there may be several of them
const SILENT_S = 3;                      // without a word for so long, another device may speak

/** `struct audioSyncPacket` in WLED: char header[6]; uint8 reserved1[2]; float sampleRaw, sampleSmth; uint8 samplePeak,
 * reserved2; uint8 fftResult[16]; uint16 reserved3; float FFT_Magnitude, FFT_MajorPeak. */
const SIZE = 44, HEADER = Buffer.from('00002\0', 'latin1'), COUNT = 17, BANDS = 18, KIND = 34;
/** Ours writes this where WLED has nothing: the bands are finer (web/music/values.js), and `reserved2` counts. */
const OURS = Buffer.from('MT', 'latin1');

/** What a packet says: { bands, isOurs, count }, null if it is none. Its peak is left out: WLED means by it that much is
 * going on in one band, and not that a beat is there. */
export function readSound(bytes) {
  if (bytes.length !== SIZE || !bytes.subarray(0, HEADER.length).equals(HEADER)) return null;
  const isOurs = bytes.subarray(KIND, KIND + OURS.length).equals(OURS);
  return { bands: Uint8Array.from(bytes.subarray(BANDS, BANDS + BAND_COUNT)), isOurs, count: bytes[COUNT] };
}

/** SOUND_AT=127.0.0.1:PORT hears only this computer, so tests stay off the network. */
function placeToListen() {
  const [address, port] = (process.env.SOUND_AT ?? '').split(':');
  return port ? { address, port: Number(port) } : { port: SOUND_PORT, group: GROUP };
}

export function openSoundPort({ listen = listenAtPort, clock = now } = {}) {
  const listeners = new Set();
  let socket = null, trouble = null;
  let sender = null;                     // { address, isOurs, count, heard }

  /** Whether it comes twice, by way of two networks, or later than one that was sent after it. */
  function isOld({ isOurs, count }) {
    if (!isOurs || sender.count === undefined) return false;
    return ((count - sender.count) & 255) === 0 || ((count - sender.count) & 255) > 200;
  }
  function hear(sound, { address }) {
    const time = clock();
    if (sender && time - sender.heard > SILENT_S) sender = null;
    if (!sender) log('a microphone device can be heard');
    sender ??= { address, isOurs: sound.isOurs };
    if (address !== sender.address || isOld(sound)) return;
    Object.assign(sender, { isOurs: sound.isOurs, count: sound.count, heard: time });
    for (const tell of listeners) tell(sound, address);
  }
  function open() {
    const { port, ...place } = placeToListen();
    socket = listen(port, {
      ...place, read: readSound, hear, most: MOST, name: 'the words of a microphone device',
      trouble(what) {
        trouble = what;
      },
    });
  }
  function close() {
    socket?.close();
    socket = sender = trouble = null;
  }
  return {
    /** `tell({ bands, isOurs }, address)` hears everything from now on. Returns what ends that. */
    listen(tell) {
      listeners.add(tell);
      if (!socket) open();
      return () => {
        listeners.delete(tell);
        if (!listeners.size) close();
      };
    },
    /** What keeps it from hearing anything (listening.js), or null. */
    trouble: () => trouble,
  };
}
