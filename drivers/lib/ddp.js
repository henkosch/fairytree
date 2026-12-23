/* DDP, the Distributed Display Protocol: colours over UDP for strings of any
 * length. http://www.3waylabs.com/ddp/
 */
export const DDP_PORT = 4048;

const LEDS_IN_A_PACKET = 480;            // 1440 bytes, the most that DDP gives a packet; more would not fit the network
const HEADER = 10;
const VERSION_1 = 0x40, PUSH = 0x01;     // push: the picture is complete, show it
const RGB_8_BITS = 0x0b;                 // the kind of data: 001 for RGB, 011 for 8 bits a colour
const DEFAULT_OUTPUT = 1;

/** Returns a function that makes the packets of a frame. `firstLed`: how many LEDs of the controller come before.
 * `isCounted`: only if nobody else sends to it, for the controller knows one count and not whose it is. */
export function openDdp({ firstLed = 0, isCounted = false } = {}) {
  let sequence = 0;                      // 1..15, one more with every packet; 0 means that nobody counts

  function packet(colours, offset, isLast) {
    const header = Buffer.alloc(HEADER);
    if (isCounted) sequence = sequence % 15 + 1;
    header[0] = VERSION_1 | (isLast ? PUSH : 0);
    header[1] = sequence;
    header[2] = RGB_8_BITS;
    header[3] = DEFAULT_OUTPUT;
    header.writeUInt32BE(offset, 4);
    header.writeUInt16BE(colours.length, 8);
    return Buffer.concat([header, colours]);
  }
  return frame => {
    const packets = [], most = LEDS_IN_A_PACKET * 3;
    for (let at = 0; at < frame.length; at += most) {
      packets.push(packet(frame.subarray(at, at + most), firstLed * 3 + at, at + most >= frame.length));
    }
    return packets;
  };
}
