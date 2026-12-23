/* Two pretended controllers for DMX over the network, stricter than real ones:
 * for E1.31, written from table 1 and chapters 5 to 7 of ANSI E1.31-2016, and
 * for Art-Net, written from https://art-net.org.uk/downloads/art-net.pdf.
 */
import { Lights, bind } from './pretended-lights.js';

/** Puts what comes for a universe where it belongs on the string: `size` channels in each, from `channel` on in the
 * first one. */
class DmxLights extends Lights {
  constructor({ address, port, leds, universe, channel = 1, size = 510 }) {
    super(leds);
    Object.assign(this, { address, port, universe, channel, size });
    this.sequences = {}; // of each universe
    const bytes = channel - 1 + leds * 3;
    this.lastUniverse = universe + Math.ceil(bytes / size) - 1;
  }
  takes = universe => universe >= this.universe && universe <= this.lastUniverse;
  put(universe, channels) {
    const before = (universe - this.universe) * this.size - (this.channel - 1);
    channels.subarray(0, this.size).forEach((value, i) => {
      const at = before + i;
      if (at >= 0 && at < this.rgb.length) this.rgb[at] = value;
    });
    if (universe === this.lastUniverse) this.show();
  }
  async power(on = true) {
    if (!on) return this.socket.close();
    this.sequences = {};
    this.socket = await bind(this.address, this.port);
    this.socket.on('message', (packet, from) => this.hear(packet, from));
    return this;
  }
}

/** A field of the packet that always has the same value: [where, how many bytes, value, what it is]. */
const E131_FIXED = [
  [0, 2, 0x0010, 'preamble size'],
  [2, 2, 0x0000, 'post-amble size'],
  [18, 4, 0x00000004, 'vector of the root layer'],
  [40, 4, 0x00000002, 'vector of the framing layer'],
  [109, 2, 0, 'synchronization address'],
  [117, 1, 0x02, 'vector of the DMP layer'],
  [118, 1, 0xa1, 'address type'],
  [119, 2, 0, 'first property address'],
  [121, 2, 1, 'address increment'],
  [125, 1, 0, 'start code'],
];
/** The length of each layer is counted from here to the end; before it stands 0x7. */
const E131_LENGTHS = { root: 16, framing: 38, dmp: 115 };
const E131_ID = Buffer.from([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0x00, 0x00, 0x00]);

export class FakeE131 extends DmxLights {
  ends = 0; // packets that said that this source has ended
  senders = new Set();
  problemWith(packet) {
    if (packet.length < 126 || packet.length > 638) return `${packet.length} bytes`;
    if (!packet.subarray(4, 16).equals(E131_ID)) return 'not from ACN';
    for (const [at, bytes, value, what] of E131_FIXED) if (packet.readUIntBE(at, bytes) !== value) return what;
    for (const [layer, at] of Object.entries(E131_LENGTHS)) {
      if (packet.readUInt16BE(at) !== (0x7000 | (packet.length - at))) return `length of the ${layer} layer`;
    }
    const name = packet.subarray(44, 108);
    if (name[0] === 0 || name[63] !== 0) return 'source name';
    if (packet[108] > 200) return 'priority';
    if (packet[112] & ~0x40) return 'options';
    if (packet.readUInt16BE(123) !== packet.length - 125) return 'number of values';
    const isUuid = packet[22 + 6] >> 4 >= 1 && packet[22 + 8] >> 6 === 0b10;
    return isUuid ? undefined : 'the CID is no UUID';
  }
  hear(packet) {
    const problem = this.problemWith(packet);
    if (problem) return this.fault(problem);
    const universe = packet.readUInt16BE(113);
    if (!this.takes(universe)) return this.fault(`universe ${universe}`);
    const sequence = packet[111];
    if (!this.follows(this.sequences[universe], sequence, 0, 255)) this.fault(`sequence ${sequence} in ${universe}`);
    this.sequences[universe] = sequence;
    this.senders.add(packet.toString('hex', 22, 38));
    this.priority = packet[108];
    if (packet[112] & 0x40) this.ends++;
    else this.put(universe, packet.subarray(126));
  }
}

const ART_NET = Buffer.from('Art-Net\0', 'latin1');
export class FakeArtnet extends DmxLights {
  constructor({ ports, mac = [0xaa, 0xbb, 0xcc, 0, 0, 1], name = 'A node', answers = true, delay = 0, ...lights }) {
    super({ port: ports[0], ...lights });
    Object.assign(this, { replyPort: ports[1], mac, name, answers, delay });
    this.polls = 0;
  }
  hear(packet, from) {
    if (packet.length < 14 || !packet.subarray(0, 8).equals(ART_NET)) return this.fault('not Art-Net');
    if (packet.readUInt16BE(10) !== 14) return this.fault('protocol version');
    const op = packet.readUInt16LE(8);
    if (op === 0x2000) return this.poll(packet, from);
    return op === 0x5000 ? this.dmx(packet) : this.fault(`operation ${op.toString(16)}`);
  }
  dmx(packet) {
    const [sequence, physical] = [packet[12], packet[13]];
    const universe = (packet[15] << 8) | packet[14];
    const length = (packet[16] << 8) | packet[17];
    if (packet[15] & 0x80) return this.fault('net');
    if (physical) return this.fault('physical');
    if (length % 2 || length < 2 || length > 512 || packet.length !== 18 + length) return this.fault(`length ${length}`);
    if (!this.takes(universe)) return this.fault(`universe ${universe}`);
    if (sequence === 0 || !this.follows(this.sequences[universe], sequence, 1, 255)) this.fault(`sequence ${sequence}`);
    this.sequences[universe] = sequence;
    return this.put(universe, packet.subarray(18));
  }
  poll(packet, from) {
    if (packet[12] || packet[13]) this.fault('a poll with flags that nobody here needs');
    this.polls++;
    if (!this.answers) return;
    // A reply for every four outputs, as old nodes do.
    for (let first = this.universe, index = 1; first <= this.lastUniverse; first += 4, index++) {
      setTimeout(() => this.reply(first, index, from.address), this.delay).unref();
    }
  }
  reply(first, bindIndex, to) {
    const reply = Buffer.alloc(239);
    ART_NET.copy(reply);
    reply.writeUInt16LE(0x2100, 8);
    Buffer.from(this.address.split('.').map(Number)).copy(reply, 10);
    reply.writeUInt16LE(0x1936, 14);
    reply[18] = (first >> 8) & 0x7f;
    reply[19] = (first >> 4) & 0x0f;
    reply.write(this.name.slice(0, 17), 26, 'latin1');
    reply.write(this.name, 44, 'latin1');
    for (let i = 0; i < 4; i++) {
      const isUsed = first + i <= this.lastUniverse;
      reply[174 + i] = isUsed ? 0x80 : 0;
      reply[190 + i] = isUsed ? (first + i) & 0x0f : 0;
    }
    Buffer.from(this.mac).copy(reply, 201);
    reply[211] = bindIndex;
    if (!this.socket) return;
    try {
      this.socket.send(reply, this.replyPort, to);
    } catch {
      // Its power was cut meanwhile.
    }
  }
}
