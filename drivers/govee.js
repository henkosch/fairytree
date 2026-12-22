/* Govee strings over the home network ("LAN control" must be switched on in the
 * Govee app). Written for and measured on the H80C4.
 *
 * Commands go to port 4003 (the scan to 4001). Replies always come back to port
 * 4002 of the sender, from a random port, so only one process on a computer can
 * listen. That is the supervisor, the only one that calls discover() and
 * health(): they share the listener below, which opens when first needed. The
 * players only send.
 */
import dgram from 'node:dgram';
import net from 'node:net';

// Both can be set from outside, for the tests and for networks where the usual
// group address does not get through (then a list of addresses to ask). Looked up
// at every use, so a test that sets them late still never talks to real lights.
const port = which => Number((process.env.GOVEE_PORTS || '4001,4002,4003').split(',')[['scan', 'reply', 'command'].indexOf(which)]);
const everybody = () => (process.env.GOVEE_EVERYBODY || '239.255.255.250').split(',');

/** How many LEDs a model has. The strings do not say, so for others the owner is asked. */
const LEDS = { H80C4: 200 };

// A string needs about 29 ms for one frame, keeps one more waiting and drops
// the rest (measured 2026-12-21), so this is the most it can take. 20 a second
// was tried and looked worse.
const FPS = 30;

// The LEDs stay dark below a few steps of red and blue, while green lights
// from 1 (measured with the levels pattern on 2026-12-19; blue needed 4, not 3). So dim colours
// turned green, and red or blue dropped out as a light faded. Each colour is
// lifted by its dead zone, so what the effect asks for is what the tree shows.
const DEAD_ZONE = [2, 0, 4];
const LIFTED = DEAD_ZONE.map(zone => Uint8Array.from({ length: 256 }, (_, v) => (v ? Math.round(zone + v * (255 - zone) / 255) : 0)));

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- talking
/** A lost message is normal here (Wi-Fi, a string without power): the next one gets through. */
const say = (sock, address, cmd, data) =>
  sock.send(JSON.stringify({ msg: { cmd, data } }), port(cmd === 'scan' ? 'scan' : 'command'), address, () => {});

let listener = null;
const questions = new Set();         // waiting for a reply: { cmd, address, hear }
function listen() {
  listener ??= new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    sock.on('error', e => { listener = null; sock.close(); reject(e); });       // the next question opens it again
    sock.on('message', (raw, from) => {
      let msg;
      try { msg = JSON.parse(raw).msg; } catch (e) { return; }
      for (const q of questions) if (msg?.cmd === q.cmd && (!q.address || q.address === from.address)) q.hear(msg.data || {}, from.address);
    });
    sock.bind(port('reply'), () => { sock.unref(); resolve(sock); });
  });
  return listener;
}
/** The reply's data, or null if none came in time. */
async function ask(address, cmd, data, timeout) {
  const sock = await listen();
  return new Promise(resolve => {
    const done = reply => { clearTimeout(timer); questions.delete(question); resolve(reply); };
    const question = { cmd, address, hear: done };
    const timer = setTimeout(done, timeout, null);
    questions.add(question);
    say(sock, address, cmd, data);
  });
}

// ---------------------------------------------------------------- finding
const describe = (reply, address) => ({ id: reply.device, name: `Govee ${reply.sku}`, address, leds: LEDS[reply.sku] ?? null });
const SCAN = { account_topic: 'reserve' };

async function discover({ timeout = 2000, address } = {}) {
  if (address) {
    const reply = await ask(address, 'scan', SCAN, timeout);
    return reply ? [describe(reply, address)] : [];
  }
  const sock = await listen(), found = new Map();
  const question = { cmd: 'scan', hear: (reply, from) => found.set(from, describe(reply, from)) };
  questions.add(question);
  // Twice, because Wi-Fi may lose one.
  for (let i = 0; i < 2; i++) {
    for (const where of everybody()) say(sock, where, 'scan', SCAN);
    await sleep(timeout / 2);
  }
  questions.delete(question);
  return [...found.values()];
}

// -------------------------------------------------------------- one string
const xor = bytes => bytes.reduce((a, b) => a ^ b, 0);

class GoveeString {
  constructor({ address, leds }, sock) {
    this.address = address; this.leds = leds; this.fps = FPS;
    this.sock = sock;
    this.announce = 0;               // frames still to begin with "DreamView on"
    this.off = false;                // switched off, as far as health() knows
    this.lit = new Uint8Array(leds * 3);
  }
  raw(op, payload) {
    const packet = Buffer.concat([Buffer.from([0xbb, payload.length >> 8, payload.length & 255, op]), payload, Buffer.alloc(1)]);
    packet[packet.length - 1] = xor(packet);
    say(this.sock, this.address, 'razer', { pt: packet.toString('base64') });
  }
  /** DreamView on or off: while on, the string shows only the frames sent. */
  stream(on) { this.raw(0xb1, Buffer.from([on ? 1 : 0])); }

  async start() {
    if (this.off) { say(this.sock, this.address, 'turn', { value: 1 }); this.off = false; }
    this.announce = 3;               // said a few times, Wi-Fi may lose one
  }
  paint(frame) {
    if (this.announce > 0) { this.stream(true); this.announce--; }
    this.raw(0xb0, Buffer.concat([Buffer.from([0, this.leds]), frame]));
  }
  async stop() {
    this.announce = 0;
    for (let i = 0; i < 3; i++) { this.stream(false); await sleep(100); }
  }

  /** After a power cut or a Wi-Fi drop the string is out of DreamView and shows
   * its own colour. So it is asked whether DreamView is on. */
  async health({ timeout = 1000 } = {}) {
    try {
      const packet = Buffer.from((await ask(this.address, 'status', {}, timeout))?.pt || '', 'base64');
      const clear = packet.length === 6 && packet.subarray(0, 4).equals(Buffer.from([0xbb, 0, 1, 0xb2])) && xor(packet) === 0;
      if (!clear) return { ok: false, detail: 'no answer' };
      const ready = packet[4] === 1;
      if (!ready) this.off = (await ask(this.address, 'devStatus', {}, timeout))?.onOff === 0;
      return { ok: true, detail: '', ready };
    } catch (e) {
      // Another server or program listens here: two senders would only fight over the string.
      if (e.code === 'EADDRINUSE') return { ok: false, detail: 'port taken', hold: true };
      return { ok: false, detail: e.message };
    }
  }
  close() { this.sock.close(); }

  /** The lift makes even the faintest step a visible one, so a colour wavering
   * between 0 and 1 would blink: it comes on from 2 and goes out at 0. A dimmed
   * frame does not waver, and at 5% many lights are at 1: there they all come on. */
  correct(frame, dimmed = false) {
    return frame.map((v, j) => {
      if (v === 0) this.lit[j] = 0; else if (v >= 2 || dimmed) this.lit[j] = 1;
      return this.lit[j] ? LIFTED[j % 3][v] : 0;
    });
  }
}

export default {
  id: 'govee',
  name: 'Govee',
  settings: [
    { key: 'address', label: 'IP address', required: true },
    { key: 'id', label: 'Device id' },
    { key: 'leds', label: 'Number of LEDs', required: true },
  ],
  help: {
    en: [
      'Open the Govee Home app and tap your lights.',
      'Tap the gear in the top right corner.',
      'Switch on “LAN Control”. If it is not there, first update the lights in the app; some kinds do not have it at all.',
      'Wait half a minute, then search again.',
    ],
    hu: [
      'Nyisd meg a Govee Home alkalmazást, és koppints a füzéredre.',
      'Koppints a fogaskerékre a jobb felső sarokban.',
      'Kapcsold be a „LAN Control” kapcsolót. Ha nincs ott, előbb frissítsd a füzért az alkalmazásban; némelyik fajtában egyáltalán nincs ilyen.',
      'Várj fél percet, aztán keress újra.',
    ],
  },
  discover,
  async open(config) {
    // Their answers are told apart by where they come from, so a name would not do.
    if (!net.isIP(config.address || '')) throw Object.assign(new Error('the address must be an IP address'), { key: 'address' });
    // A frame says its length in one byte.
    if (!(config.leds >= 1 && config.leds <= 255)) throw Object.assign(new Error('the number of LEDs must be 1 to 255'), { key: 'leds' });
    const sock = dgram.createSocket('udp4');
    sock.on('error', () => {});      // no network just now: the supervisor notices
    await new Promise((resolve, reject) => { sock.once('error', reject); sock.bind(0, resolve); });
    return new GoveeString(config, sock);
  },
};
