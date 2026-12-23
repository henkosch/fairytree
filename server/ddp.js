/* Pictures that other light programs send: DDP, the Distributed Display Protocol,
 * as http://www.3waylabs.com/ddp/ describes it. xLights and LedFx speak it, usually
 * with WLED. It has no password and no way to say who sends.
 *
 * Here is what arrives at one port: packets that make sense, from computers at
 * home. What is made of them is in received.js.
 */
import dgram from 'node:dgram';
import net from 'node:net';
import { log } from '../common/log.js';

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
/** Addresses that only exist at home. A packet from the internet, should one get here, has another one. */
const HOME = new net.BlockList();
const HOME_NETWORKS = [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]];
for (const [address, bits] of HOME_NETWORKS) HOME.addSubnet(address, bits);
export const isFromHome = address => HOME.check(address);

/** Packets in a second. The largest tree there can be, 5000 LEDs, needs 660 for 60 pictures. */
const MOST = 3000;
const REST_MS = 5000;                    // so long nobody listens after more than that

/** Listens at a port until it is closed. `hear(packet, { address, port })` gets what makes sense, `trouble(what)`
 * is told 'port taken', 'flood', or null when all is well. */
export function listenAt(port, { hear, trouble, create = () => dgram.createSocket('udp4') }) {
  let socket = null, isClosed = false, again = null;
  let count = 0;                         // packets in this second

  function listen() {
    socket = create();
    socket.on('error', e => {
      if (isClosed) return;
      log('pictures from other programs cannot be received:', e.message);
      trouble(e.code === 'EADDRINUSE' ? 'port taken' : 'failed');
      rest();
    });
    socket.on('message', (bytes, from) => {
      count++;
      if (count > MOST) return flood();
      const packet = isFromHome(from.address) && readPacket(bytes);
      if (packet) hear(packet, from);
      return undefined;
    });
    socket.bind(port, () => trouble(null));
  }
  /** Closed, so nobody has to look at what comes. Then once more. */
  function rest() {
    socket?.close();
    socket = null;
    clearTimeout(again);
    again = setTimeout(listen, REST_MS);
  }
  function flood() {
    if (!socket) return;
    log('far too much comes from other programs, nothing is received for a moment');
    trouble('flood');
    rest();
  }
  const second = setInterval(() => {
    count = 0;
  }, 1000);
  listen();
  return {
    close() {
      isClosed = true;
      clearInterval(second);
      clearTimeout(again);
      socket?.close();
      socket = null;
    },
  };
}
