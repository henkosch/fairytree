/* What all pretended lights have in common: free ports on this computer, and
 * the pictures and faults they write down.
 */
import dgram from 'node:dgram';
import net from 'node:net';
import './pretended-home.js';

export const bind = (address, port) =>
  new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', reject);
    socket.bind(port, address, () => {
      socket.removeAllListeners('error');
      socket.on('error', () => {});
      resolve(socket);
    });
  });

/** Windows keeps whole ranges of ports for itself, other ones for TCP than for UDP. */
const isFreeForTcp = port =>
  new Promise(resolve => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
/** So many ports that nobody uses, neither for UDP nor for TCP. */
export async function freePorts(count = 3) {
  const sockets = [];
  const ports = [];
  while (ports.length < count) {
    const socket = await bind('127.0.0.1', 0);
    sockets.push(socket);
    if (await isFreeForTcp(socket.address().port)) ports.push(socket.address().port);
  }
  await Promise.all(sockets.map(socket => new Promise(done => socket.close(done))));
  return ports;
}

/** Lights that remember what they were shown. `leds`: how many hang on them. */
export class Lights {
  constructor(leds) {
    this.leds = leds;
    this.frames = []; // { at, rgb }, as they were shown
    this.faults = []; // what real ones would not have understood
    this.rgb = new Uint8Array(leds * 3);
  }
  fault(what) {
    this.faults.push(what);
  }
  show() {
    this.frames.push({ at: performance.now(), rgb: this.rgb.slice() });
  }
  /** Whether it is one more than the one before, in a circle from `first` to `last`. */
  follows(before, sequence, first, last) {
    return before === undefined || sequence === (before === last ? first : before + 1);
  }
}
