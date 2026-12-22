/* The Govee H80C4 LAN protocol, shared by the server (which watches the
 * strings) and the players (which send them frames).
 *
 * Commands go to port 4003 (scan to 4001). Replies always come back to port
 * 4002 of the sender, from a random port, so only one process can listen:
 * the server. The players only send.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Both strings: {ip, id end}. They live in lamps.json (not in the repository). */
const LAMPS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'lamps.json'), 'utf8')).lamps;
const REPLY_PORT = 4002;

const xor = buf => buf.reduce((a, b) => a ^ b, 0);
const encode = buf => Buffer.concat([buf, Buffer.from([xor(buf)])]).toString('base64');
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Lamp {
  constructor(ip, suffix, sock) {
    this.ip = ip; this.suffix = suffix; this.sock = sock; this.waiting = null;
    sock.on('message', (raw, from) => {
      if (from.address !== this.ip || !this.waiting) return;
      try {
        const msg = JSON.parse(raw).msg;
        if (msg.cmd === this.waiting.cmd) { const w = this.waiting; this.waiting = null; w.resolve(msg.data); }
      } catch (e) { /* not ours */ }
    });
  }
  send(cmd, data = {}) {
    this.sock.send(JSON.stringify({msg: {cmd, data}}), cmd === 'scan' ? 4001 : 4003, this.ip);
  }
  /** The reply's data, or null after a second without one. */
  read(cmd, data = {}) {
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.waiting = null; resolve(null); }, 1000);
      this.waiting = {cmd, resolve: d => { clearTimeout(timer); resolve(d); }};
      this.send(cmd, data);
    });
  }
  raw(op, payload) {
    const head = Buffer.from([0xbb, payload.length >> 8, payload.length & 255, op]);
    this.send('razer', {pt: encode(Buffer.concat([head, payload]))});
  }
  paint(colors) { this.raw(0xb0, Buffer.from([0, colors.length, ...colors.flat()])); }
  /** DreamView on or off: while on, the string shows only the frames sent. */
  stream(on) { this.raw(0xb1, Buffer.from([on ? 1 : 0])); }
  /** 1 or 0 if the string says whether DreamView is on, null without a clear answer. */
  async streaming() {
    const pt = Buffer.from(((await this.read('status')) || {}).pt || '', 'base64');
    if (pt.length === 6 && pt.subarray(0, 4).equals(Buffer.from([0xbb, 0, 1, 0xb2])) && xor(pt) === 0) return pt[4];
    return null;
  }
}

export { LAMPS, REPLY_PORT, Lamp, sleep };
