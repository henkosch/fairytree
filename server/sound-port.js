/* What a microphone device in the home has heard: WLED's "UDP Sound Sync", version 2,
 * which an ESP32 with WLED sends ("sound reactive"), and our own addition to the Voice PE
 * (packaging/voice-pe/esphome/tree_music). No sound comes here, only how strong 16 bands of pitches
 * are, some fifty times a second.
 *
 * One port for the whole home, open as long as some tree wants to hear it, or somebody looks
 * at what comes (sound-meter.js). Several devices are kept apart, so each tree can have its
 * own.
 */
import net from 'node:net';
import { listenAtPort } from './listening.js';
import { log } from '../shared/node/log.js';
import { now } from '../shared/node/clock.js';
import { BAND_COUNT } from '../effects/engine/hearing/values.js';

/** Theirs: `audioSyncPort`, and the group in connectUDPSoundSync() (usermods/audioreactive_v1/audio_reactive.cpp). */
export const SOUND_PORT = 11988;
const GROUP = '239.0.0.1';
const MOST_DEVICES = 8;                  // are told apart; a ninth is not heard
const MOST = 200;                        // packets a second of one device: WLED sends 45, ours 50
const MOST_OF_ALL = 2 * MOST_DEVICES * MOST;       // whoever sends that much means no good
const SILENT_S = 3;                      // without a word for so long, another device may speak
const LATELY_S = 600;                    // and so long it can still be chosen

/** `struct audioSyncPacket` in WLED: char header[6]; uint8 reserved1[2]; float sampleRaw, sampleSmth; uint8 samplePeak,
 * reserved2; uint8 fftResult[16]; uint16 reserved3; float FFT_Magnitude, FFT_MajorPeak. */
const SIZE = 44, HEADER = Buffer.from('00002\0', 'latin1'), COUNT = 17, BANDS = 18, KIND = 34, NAME = 36;
/** Ours writes this where WLED has nothing: the bands are finer (effects/engine/hearing/values.js), and `reserved2` counts. */
const OURS = Buffer.from('MT', 'latin1');
/** The name of one of ours, in the place of the two last numbers: "0a1", a zero, "b2c", a zero. */
const NAME_FORM = /^([0-9a-f]{3})\0([0-9a-f]{3})\0$/;
/** What a device is known by: its name, or without one its address. */
export const isDevice = id => typeof id === 'string' && (/^[0-9a-f]{6}$/.test(id) || net.isIPv4(id));

/** What a packet says: { bands, isOurs, name, count }, null if it is none. `name` is null if it says none: WLED never
 * does, and neither did ours at first. Its peak is left out: WLED means by it that much is going on in one band, and not
 * that a beat is there. */
export function readSound(bytes) {
  if (bytes.length !== SIZE || !bytes.subarray(0, HEADER.length).equals(HEADER)) return null;
  const isOurs = bytes.subarray(KIND, KIND + OURS.length).equals(OURS);
  const [, first, last] = (isOurs && NAME_FORM.exec(bytes.toString('latin1', NAME))) || [];
  const bands = Uint8Array.from(bytes.subarray(BANDS, BANDS + BAND_COUNT));
  return { bands, isOurs, name: first ? first + last : null, count: bytes[COUNT] };
}

/** SOUND_AT=127.0.0.1:PORT hears only this computer, so tests stay off the network. */
function placeToListen() {
  const [address, port] = (process.env.SOUND_AT ?? '').split(':');
  return port ? { address, port: Number(port) } : { port: SOUND_PORT, group: GROUP };
}

export function openSoundPort({ listen = listenAtPort, clock = now } = {}) {
  const listeners = new Set();           // { tell, isFor(device) }
  let socket = null, trouble = null;
  /** Those that were heard lately: id -> { id, name, isOurs, address, heard, count, and how many packets in this
   * `second` }. */
  const devices = new Map();
  let first = null;                      // the one for whoever takes any: the first that spoke, until it is silent

  const speaks = device => clock() - device.heard <= SILENT_S;
  /** Whether it comes twice, by way of two networks, or later than one that was sent after it. */
  function isOld({ isOurs, count }, device) {
    if (!isOurs || device.count === undefined || !speaks(device)) return false;
    return ((count - device.count) & 255) === 0 || ((count - device.count) & 255) > 200;
  }
  function isTooMuch(device) {
    const second = Math.floor(clock());
    if (second !== device.second) Object.assign(device, { second, packets: 0 });
    return ++device.packets > MOST;
  }
  /** Those that have not been heard for long are forgotten; if there is no room, also the one that has been silent the
   * longest. */
  function makeRoom() {
    for (const [id, { heard }] of devices) if (clock() - heard > LATELY_S) devices.delete(id);
    if (devices.size < MOST_DEVICES) return;
    const [oldest] = [...devices.values()].sort((a, b) => a.heard - b.heard);
    if (!speaks(oldest)) devices.delete(oldest.id);
  }
  /** Another device has this address now, or the same one says its name now: what was there before is gone. It is
   * looked at with every packet, for only after a while without a word is it certain. */
  function forgetOthersAt(address, id) {
    for (const other of devices.values()) {
      if (other.address === address && other.id !== id && !speaks(other)) devices.delete(other.id);
    }
  }
  /** The device with this name or address, null if there are too many. */
  function deviceOf({ isOurs, name }, address) {
    const id = name ?? address;
    if (!devices.has(id)) {
      makeRoom();
      if (devices.size >= MOST_DEVICES) return null;
      log('a microphone device can be heard');
      devices.set(id, { id, name, isOurs, address, heard: clock(), count: undefined });
    }
    return devices.get(id);
  }
  function hear(sound, { address }) {
    const device = deviceOf(sound, address);
    if (!device || isTooMuch(device) || isOld(sound, device)) return;
    Object.assign(device, { address, isOurs: sound.isOurs, count: sound.count, heard: clock() });
    forgetOthersAt(address, device.id);
    if (!first || !speaks(first)) first = device;
    for (const { tell, isFor } of listeners) if (isFor(device)) tell(sound, device);
  }
  function open() {
    const { port, ...place } = placeToListen();
    socket = listen(port, {
      ...place, read: readSound, hear, most: MOST_OF_ALL, name: 'the words of a microphone device',
      trouble(what) {
        trouble = what;
      },
    });
  }
  function close() {
    socket?.close();
    socket = first = trouble = null;
  }
  function addListener(listener) {
    listeners.add(listener);
    if (!socket) open();
    return () => {
      listeners.delete(listener);
      if (!listeners.size) close();
    };
  }
  return {
    /** `tell({ bands, isOurs }, { id, address })` hears a device from now on: the one with the id that `wanted()` says,
     * or if that is null whichever spoke first. Returns what ends that. */
    listen: (tell, wanted = () => null) => addListener({ tell, isFor: ({ id }) => id === (wanted() ?? first.id) }),
    /** The same for every device that speaks. */
    listenToAll: tell => addListener({ tell, isFor: () => true }),
    /** Those that were heard lately, for the page: { id, name, ours, address, speaks }, `name` null if it says none. */
    devices: () => [...devices.values()]
      .filter(({ heard }) => clock() - heard <= LATELY_S)
      .map(device => ({
        id: device.id, name: device.name, ours: device.isOurs, address: device.address, speaks: speaks(device),
      })),
    /** What keeps it from hearing anything (listening.js), or null. */
    trouble: () => trouble,
  };
}
