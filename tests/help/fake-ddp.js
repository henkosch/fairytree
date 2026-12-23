/* A controller that takes DDP, written from http://www.3waylabs.com/ddp/ and
 * stricter than any real one.
 */
import { Lights, bind } from './pretended-lights.js';

const HEADER = 10;
const MOST_DATA = 1440;

export class DdpReceiver extends Lights {
  constructor(leds) {
    super(leds);
    this.sequence = undefined;
    this.written = new Uint8Array(leds * 3); // which bytes have come since the last picture
  }
  /** What is wrong with a packet, or nothing. */
  problemWith(packet) {
    if (packet.length < HEADER) return 'shorter than its header';
    if (packet[0] >> 6 !== 1) return 'not version 1';
    if (packet[0] & 0b00111110) return 'flags that a plain picture does not have';
    if (packet[1] >> 4) return 'reserved bits beside the sequence';
    const sequence = packet[1] & 15;
    // 0 means that nobody counts.
    if (sequence !== 0 && !this.follows(this.sequence, sequence, 1, 15)) return `sequence ${sequence}`;
    if (packet[2] !== 0b00_001_011) return `data type ${packet[2]}: not RGB with 8 bits each`;
    if (packet[3] !== 1) return `not for the default output: ${packet[3]}`;
    const offset = packet.readUInt32BE(4);
    const length = packet.readUInt16BE(8);
    if (length !== packet.length - HEADER) return `says ${length} bytes and has ${packet.length - HEADER}`;
    if (length > MOST_DATA) return 'too long for a network packet';
    if (offset + length > this.rgb.length) return 'more LEDs than there are';
    return undefined;
  }
  hearDdp(packet) {
    const problem = this.problemWith(packet);
    this.sequence = packet[1] & 15;
    if (problem) return this.fault(problem);
    const offset = packet.readUInt32BE(4);
    this.rgb.set(packet.subarray(HEADER), offset);
    this.written.fill(1, offset, offset + packet.length - HEADER);
    const isPush = !!(packet[0] & 1);
    if (!isPush) return;
    if (!this.written.every(Boolean)) this.fault('shown before all of it has come');
    this.written.fill(0);
    this.show();
  }
}

export class FakeDdp extends DdpReceiver {
  constructor({ address, port, leds }) {
    super(leds);
    Object.assign(this, { address, port });
  }
  async power(on = true) {
    if (!on) return this.socket.close();
    this.socket = await bind(this.address, this.port);
    this.socket.on('message', packet => this.hearDdp(packet));
    return this;
  }
}
