/* A light program for the tests that sends its pictures as
 * http://www.3waylabs.com/ddp/ says, byte by byte. It shares no code with the
 * program: a mistake in one of them has to show.
 */
import dgram from 'node:dgram';

/** The specification: at most so many bytes of colours in a packet. */
const LARGEST = 1440;

/** A packet. Everything may be told to be wrong. */
export function packetOf(colours = [], options = {}) {
  const { offset = 0, push = false, type = 0x0b, id = 1, number = 0, time = null, flags = 0x40 } = options;
  const { length = colours.length } = options;
  const header = Buffer.alloc(time === null ? 10 : 14);
  header[0] = flags | (push ? 0x01 : 0) | (time === null ? 0 : 0x10);
  header[1] = number;
  header[2] = type;
  header[3] = id;
  header.writeUInt32BE(offset, 4);
  header.writeUInt16BE(length, 8);
  if (time !== null) header.writeUInt32BE(time, 10);
  return Buffer.concat([header, Buffer.from(colours)]);
}

/** Sends from an address of this computer to a port of it. */
export async function openSender(port, { address = '127.0.0.1' } = {}) {
  const socket = dgram.createSocket('udp4');
  await new Promise(done => socket.bind(0, address, done));
  let number = 0;
  const send = bytes => new Promise(done => socket.send(bytes, port, '127.0.0.1', done));
  return {
    send,
    /** A whole picture, in as many packets as it takes; the last one is the push, unless `push` is false. */
    async picture(colours, { push = true, ...options } = {}) {
      for (let at = 0; at < colours.length; at += LARGEST) {
        number = (number % 15) + 1;
        const isLast = at + LARGEST >= colours.length;
        const part = colours.subarray(at, at + LARGEST);
        await send(packetOf(part, { ...options, offset: (options.offset ?? 0) + at, push: push && isLast, number }));
      }
    },
    /** "All together, now", as xLights sends it, from wherever this one sends. */
    push: () => send(packetOf([], { push: true, type: 0x80 })),
    close: () => socket.close(),
  };
}
