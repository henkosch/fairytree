/* Pictures that other light programs send: DDP, the Distributed Display Protocol,
 * as http://www.3waylabs.com/ddp/ describes it. xLights and LedFx speak it, usually
 * with WLED. It has no password and no way to say who sends.
 *
 * Here is what arrives at one port: packets that make sense, from computers at
 * home. What is made of them is in external-pictures.js.
 */
import { listenAtPort } from '../lib/udp-listener.js';

/** The port of the protocol. */
export const USUAL_PORT = 4048;

// ---------------------------------------------------------------- a packet
/** The bits of the first byte. */
const VERSION = 0xc0, VERSION_1 = 0x40, HAS_TIME = 0x10, FROM_STORAGE = 0x08, IS_REPLY = 0x04, IS_QUESTION = 0x02, PUSH = 0x01;
const HEADER = 10, TIME = 4;
/** What the colours are: r, g and b of a byte each (0x0b). xLights does not say (0), the reference code says 1. */
const RGB = [0x00, 0x01, 0x0b];
/** For whom it is: the lights of whoever hears it, or part of them. From 246 on are settings, questions and DMX. */
const isForLights = id => (id > 0 && id < 246) || id === 255;

/** What a packet says: { push, offset, data }. `push`: what has come so far is a whole picture. `data` are the
 * colours from byte number `offset` on, and may be empty. Null for everything else. */
export function readPacket(bytes) {
  if (bytes.length < HEADER) return null;
  const [flags, , type, id] = bytes, start = HEADER + (flags & HAS_TIME ? TIME : 0), length = bytes.readUInt16BE(8);
  if ((flags & VERSION) !== VERSION_1 || flags & (FROM_STORAGE | IS_REPLY | IS_QUESTION) || !isForLights(id)) return null;
  // Whether it is a push alone or colours, all that was promised has to be there.
  if (bytes.length < start + length || (length > 0 && !RGB.includes(type))) return null;
  return { push: (flags & PUSH) !== 0, offset: bytes.readUInt32BE(4), data: bytes.subarray(start, start + length) };
}

// ---------------------------------------------------------------- the port
/** Packets in a second. The largest tree there can be, 5000 LEDs, needs 660 for 60 pictures. */
const MOST = 3000;

/** Listens at a port until it is closed. `hear(packet, { address, port })` gets what makes sense, `trouble(what)`
 * is told 'port taken', 'flood', or null when all is well. */
export const listenAt = (port, { hear, trouble, create }) => listenAtPort(port, {
  read: readPacket, hear, trouble, create, most: MOST, name: 'pictures from other programs',
});
