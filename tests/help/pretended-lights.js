/* What all pretended lights have in common: free ports on this computer, and
 * the pictures and faults they write down.
 */
import dgram from 'node:dgram';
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

/** So many ports that nobody uses. */
export async function freePorts(count) {
  const sockets = await Promise.all(Array.from({ length: count }, () => bind('127.0.0.1', 0)));
  const ports = sockets.map(socket => socket.address().port);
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
