/* A Govee string for the tests: speaks the same language on an address of this
 * computer (127.0.0.2, 127.0.0.3, ...), and can lose its power, answer slowly,
 * lose messages and move. Never the real ports: they belong to real lights.
 *
 * What it shows by itself and what it answers was measured on a real H80C4
 * (2026-12-23 and 24): as long as nobody has given it a colour it says black with
 * 3700 K and shines white; then it says that colour truthfully, also while it shows
 * our pictures. While it is off it takes a colour without lighting up, and refuses
 * "DreamView on". How it comes and goes is below: MS.
 */
import './pretended-home.js';
import dgram from 'node:dgram';

const bind = (address, port) =>
  new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    sock.once('error', reject);
    sock.bind(port, address, () => resolve(sock));
  });

/** Three free ports: [scan, reply, command]. */
export async function freePorts() {
  const socks = await Promise.all([0, 0, 0].map(() => bind('127.0.0.1', 0)));
  const ports = socks.map(s => s.address().port);
  await Promise.all(socks.map(s => new Promise(r => s.close(r))));
  return ports;
}

/** Measured on two real ones with status asked every 0.1 s, in ms. */
const MS = {
  thrownOut: 200, // it has DreamView on already, or is on its way to it, and is told so once more
  unseen: 100, // a colour ends DreamView, unless it is switched on again within that time
};
/** After it was switched on, until our pictures are seen: [if "DreamView on" comes within so long, this]. */
const LIGHTS_UP_MS = [[50, 300], [200, 600], [1000, 900]];
const WHITE = 765;

const xor = bytes => bytes.reduce((a, b) => a ^ b, 0);

export class FakeGovee {
  constructor({ id, ports, address, sku = 'H80C4' }) {
    Object.assign(this, { id, address, sku });
    [this.scanPort, this.replyPort, this.commandPort] = ports;
    this.on = 1;
    this.streaming = 0;
    this.colour = { r: 0, g: 0, b: 0 }; // what it shows by itself, unless it is a white of some temperature:
    this.kelvin = 3700;
    this.echoes = true; // false: it never says which colour it was given, as other models may
    this.says = {}; // instead of what it would answer to devStatus
    this.litAt = -Infinity; // when it was switched on
    this.soon = null; // a timer: DreamView comes or goes
    this.isSpoilt = false; // a frame came between a colour and "DreamView on"
    this.told = []; // { at, cmd, data } of what changes it: colorwc and turn
    this.seen = []; // { at, what, light } whenever something else is seen: 'ours', 'own' or 'nothing'
    this.frames = []; // { at, rgb } as they came
    this.faults = []; // packets a real string would not understand
    this.delay = 0; // ms before it answers
    this.deaf = () => false; // (cmd, data) => true: this message gets lost
  }
  async power(on = true) {
    if (!on) {
      clearTimeout(this.soon);
      this.soon = null;
      for (const s of this.socks || []) s.close();
      this.socks = null;
      this.streaming = 0;
      this.look();
      return this;
    }
    this.socks = [await bind(this.address, this.scanPort), await bind(this.address, this.commandPort)];
    for (const s of this.socks) {
      s.on('message', (raw, from) => this.hear(raw, from, s));
      s.on('error', () => {});
    }
    this.look();
    return this;
  }
  async moveTo(address) {
    await this.power(false);
    this.address = address;
    await this.power();
  }

  /** What somebody in the room sees. */
  get shows() {
    if (!this.socks || !this.on) return 'nothing';
    return this.streaming ? 'ours' : 'own';
  }
  /** How much light it gives: the red, green and blue of an LED together, on average. White is 765. */
  get light() {
    if (this.shows === 'nothing') return 0;
    if (this.shows === 'own') return this.kelvin ? WHITE : this.colour.r + this.colour.g + this.colour.b;
    const { rgb } = this.frames.at(-1) ?? { rgb: [0] };
    return (3 * rgb.reduce((sum, value) => sum + value, 0)) / rgb.length;
  }
  look() {
    const { shows: what, light } = this, before = this.seen.at(-1);
    if (before?.what !== what || (what === 'own' && before.light !== light)) this.seen.push({ at: performance.now(), what, light });
  }

  hear(raw, from, sock) {
    this.obey(raw, from, sock);
    this.look();
  }
  obey(raw, from, sock) {
    const { cmd, data } = JSON.parse(raw).msg;
    if (this.deaf(cmd, data)) return;
    const reply = answer =>
      setTimeout(() => {
        if (!this.socks) return;
        this.socks[1].send(JSON.stringify({ msg: { cmd, data: answer } }), this.replyPort, from.address);
      }, this.delay).unref();
    if (cmd === 'scan') {
      if (sock === this.socks?.[0]) reply({ ip: this.address, device: this.id, sku: this.sku });
      return;
    }
    if (cmd === 'devStatus') {
      const own = this.echoes ? { color: this.colour, colorTemInKelvin: this.kelvin } : { color: { r: 0, g: 0, b: 0 }, colorTemInKelvin: 0 };
      return reply({ onOff: this.on, brightness: 100, ...own, ...this.says });
    }
    if (cmd === 'colorwc' || cmd === 'turn') {
      this.told.push({ at: performance.now(), cmd, data });
      if (cmd === 'turn') this.turn(data.value);
      else {
        Object.assign(this, { colour: data.color, kelvin: data.colorTemInKelvin });
        if (this.streaming) this.after(MS.unseen, 0);
        this.isSpoilt = false;
      }
      return;
    }
    if (cmd === 'status') {
      const pt = Buffer.from([0xbb, 0, 1, 0xb2, this.streaming, 0]);
      pt[5] = xor(pt);
      return reply({ pt: pt.toString('base64') });
    }
    if (cmd === 'razer') this.packet(Buffer.from(data.pt, 'base64'));
  }
  /** DreamView will be on or off then, if nothing comes between. */
  after(ms, streaming) {
    clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      Object.assign(this, { soon: null, streaming, isSpoilt: false });
      this.look();
    }, ms).unref();
  }
  turn(on) {
    clearTimeout(this.soon);
    Object.assign(this, { on, streaming: 0, soon: null, isSpoilt: false, litAt: on ? performance.now() : -Infinity });
  }
  announced() {
    const late = performance.now() - this.litAt;
    if (!this.on) return;
    if (this.isSpoilt) {
      // A real one does this now and then: it is out, and only the next "on" helps.
      clearTimeout(this.soon);
      Object.assign(this, { soon: null, streaming: 0, isSpoilt: false });
      return;
    }
    if (this.streaming && this.soon) {
      // Just in time after a colour.
      clearTimeout(this.soon);
      this.soon = null;
      return;
    }
    if (this.streaming || this.soon) {
      this.streaming = 0;
      this.after(MS.thrownOut, 1);
      return;
    }
    const [, takes] = LIGHTS_UP_MS.find(([within]) => late < within) ?? [];
    if (takes) this.after(takes, 1);
    else this.streaming = 1;
  }
  packet(p) {
    const length = p.readUInt16BE(1);
    const op = p[3];
    const body = p.subarray(4, -1);
    if (p[0] !== 0xbb || xor(p) !== 0 || length !== body.length) return this.faults.push(p.toString('hex'));
    if (op === 0xb1) {
      if (body[0]) return this.announced();
      clearTimeout(this.soon);
      Object.assign(this, { soon: null, streaming: 0 });
      return;
    }
    if (op !== 0xb0 || body[0] !== 0 || body.length !== 2 + 3 * body[1]) return this.faults.push(p.toString('hex'));
    if (this.streaming && this.soon) this.isSpoilt = true;
    if (this.streaming && this.on) this.frames.push({ at: performance.now(), rgb: Uint8Array.from(body.subarray(2)) });
  }
}
