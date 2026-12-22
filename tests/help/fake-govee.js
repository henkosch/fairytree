/* A Govee string for the tests: speaks the same language on an address of this
 * computer (127.0.0.2, 127.0.0.3, ...), and can lose its power, answer slowly,
 * lose messages and move. Never the real ports: they belong to real lights.
 */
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

const xor = bytes => bytes.reduce((a, b) => a ^ b, 0);

export class FakeGovee {
  constructor({ id, ports, address, sku = 'H80C4' }) {
    Object.assign(this, { id, address, sku });
    [this.scanPort, this.replyPort, this.commandPort] = ports;
    this.on = 1;
    this.streaming = 0;
    this.frames = []; // { at, rgb } as they came
    this.faults = []; // packets a real string would not understand
    this.starts = 0; // how often DreamView was switched on from off
    this.delay = 0; // ms before it answers
    this.deaf = () => false; // (cmd) => true: this message gets lost
  }
  async power(on = true) {
    if (!on) {
      for (const s of this.socks || []) s.close();
      this.socks = null;
      this.streaming = 0;
      return this;
    }
    this.socks = [await bind(this.address, this.scanPort), await bind(this.address, this.commandPort)];
    for (const s of this.socks) {
      s.on('message', (raw, from) => this.hear(raw, from, s));
      s.on('error', () => {});
    }
    return this;
  }
  async moveTo(address) {
    await this.power(false);
    this.address = address;
    await this.power();
  }

  hear(raw, from, sock) {
    const { cmd, data } = JSON.parse(raw).msg;
    if (this.deaf(cmd)) return;
    const reply = answer =>
      setTimeout(() => {
        if (!this.socks) return;
        this.socks[1].send(JSON.stringify({ msg: { cmd, data: answer } }), this.replyPort, from.address);
      }, this.delay).unref();
    if (cmd === 'scan') {
      if (sock === this.socks?.[0]) reply({ ip: this.address, device: this.id, sku: this.sku });
      return;
    }
    if (cmd === 'devStatus') return reply({ onOff: this.on, brightness: 100 });
    if (cmd === 'turn') {
      this.on = data.value;
      return;
    }
    if (cmd === 'status') {
      const pt = Buffer.from([0xbb, 0, 1, 0xb2, this.streaming, 0]);
      pt[5] = xor(pt);
      return reply({ pt: pt.toString('base64') });
    }
    if (cmd === 'razer') this.packet(Buffer.from(data.pt, 'base64'));
  }
  packet(p) {
    const length = p.readUInt16BE(1);
    const op = p[3];
    const body = p.subarray(4, -1);
    if (p[0] !== 0xbb || xor(p) !== 0 || length !== body.length) return this.faults.push(p.toString('hex'));
    if (op === 0xb1) {
      if (body[0] && !this.streaming) this.starts++;
      this.streaming = body[0];
      return;
    }
    if (op !== 0xb0 || body[0] !== 0 || body.length !== 2 + 3 * body[1]) return this.faults.push(p.toString('hex'));
    if (this.streaming && this.on) this.frames.push({ at: performance.now(), rgb: Uint8Array.from(body.subarray(2)) });
  }
}

/** Waits until something is true, and fails after so many ms. Returns how long it took. */
export async function eventually(what, happens, ms = 60000) {
  const began = performance.now();
  while (!happens()) {
    if (performance.now() - began > ms) throw new Error('waited in vain: ' + what);
    await new Promise(r => setTimeout(r, 20));
  }
  return performance.now() - began;
}
