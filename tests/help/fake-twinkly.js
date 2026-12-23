/* Twinkly lights for the tests: they speak as https://xled-docs.readthedocs.io
 * describes it, on an address of this computer (127.0.0.6, ...). They are strict:
 * what real ones would not understand is written down in `faults`. Never the real
 * ports: those belong to real lights.
 */
import { randomBytes } from 'node:crypto';
import dgram from 'node:dgram';
import http from 'node:http';

const OK = { code: 1000 };
/** So long without pictures, and they go back to a mode of their own. */
const PATIENT_MS = 3000;
const BYTES_OF = { RGB: 3, RGBW: 4, AWW: 3 };
/** What they say about themselves, for each generation (rest_api, "Device details"). */
const ABOUT = {
  1: { product_code: 'TW105SEUP06', hardware_version: '6', bytes_per_led: 4, frame_rate: 25 },
  2: { product_code: 'TWS250STP', hardware_version: '100', fw_family: 'F', frame_rate: 24 },
};

const bind = (address, port) =>
  new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', reject);
    socket.bind(port, address, () => resolve(socket));
  });

export class FakeTwinkly {
  /** `ports`: [http, search, pictures]. `firmware` and `generation` decide which packets they understand. */
  constructor({ mac, ports, address, leds = 250, kind = 'RGB', firmware = '2.8.3', generation = 2 }) {
    Object.assign(this, { mac, ports, address, leds, kind, firmware, generation });
    this.mode = 'movie';
    this.effect = 0;
    this.map = null; // what GET led/layout/full answers; null: they do not know that request
    this.logins = 0;
    this.token = null; // the only one that counts
    this.unverified = null;
    this.lasts_s = 14400;
    this.pictures = []; // { at, bytes }, as they were shown
    this.parts = [];
    this.faults = [];
    this.asked = []; // every request but the login, as 'GET led/mode'
  }
  /** Which packets they take (protocol_details, "Real time LED UDP datagram format"). */
  get packets() {
    if (this.generation === 1) return 1;
    const [major, minor, patch] = this.firmware.split('.').map(Number);
    return major * 1e6 + minor * 1e3 + patch < 2004014 ? 2 : 3;
  }
  async power(on = true) {
    if (!on) {
      clearTimeout(this.alone);
      for (const socket of this.sockets ?? []) socket.close();
      this.sockets = null;
      this.server?.closeAllConnections();
      await new Promise(done => (this.server ? this.server.close(done) : done()));
      this.server = null;
      this.token = null;
      this.mode = 'movie';
      return this;
    }
    this.server = http.createServer((request, answer) => this.hear(request, answer));
    await new Promise((done, failed) => this.server.once('error', failed).listen(this.ports[0], this.address, done));
    this.sockets = [await bind(this.address, this.ports[1]), await bind(this.address, this.ports[2])];
    this.sockets[0].on('message', (message, from) => this.searched(message, from));
    this.sockets[1].on('message', message => this.picture(message));
    for (const socket of this.sockets) socket.on('error', () => {});
    return this;
  }

  searched(message, from) {
    if (message.toString('latin1') !== '\x01discover') return this.faults.push('search');
    const itself = this.address.split('.').map(Number).reverse();
    const name = Buffer.from('Twinkly_' + this.mac.slice(-8).replaceAll(':', '').toUpperCase());
    const answer = Buffer.concat([Buffer.from(itself), Buffer.from('OK'), name, Buffer.of(0)]);
    this.sockets[0].send(answer, from.port, from.address);
  }

  // ----------------------------------------------------------------- the questions
  async hear(request, answer) {
    let text = '';
    for await (const piece of request) text += piece;
    const what = `${request.method} ${request.url.replace('/xled/v1/', '')}`;
    const say = (said, status = 200) => {
      answer.writeHead(status, { 'Content-Type': 'application/json' });
      answer.end(typeof said === 'string' ? said : JSON.stringify(said));
    };
    try {
      this.answer(what, text ? JSON.parse(text) : {}, request.headers, say);
    } catch (e) {
      this.faults.push(`${what}: ${e.message}`);
      say({ code: 1104 });
    }
  }
  answer(what, sent, headers, say) {
    if (what === 'GET gestalt') {
      const { mac, leds, kind } = this;
      const itself = { ...ABOUT[this.generation], device_name: 'Twinkly_' + mac.slice(-8).replaceAll(':', '') };
      return say({ product_name: 'Twinkly', ...itself, mac, number_of_led: leds, led_profile: kind, ...OK });
    }
    if (what === 'POST login') return this.login(sent, say);
    const token = headers['x-auth-token'];
    if (what === 'POST verify' && token && token === this.unverified) {
      if (sent['challenge-response'] !== this.response) this.faults.push('challenge-response');
      this.token = token;
      return say(OK);
    }
    const isKnown = token && token === this.token && Date.now() < this.until;
    if (!isKnown) return say('Invalid Token.', 401);
    this.asked.push(what);
    if (what === 'GET fw/version') return say({ version: this.firmware, ...OK });
    if (what === 'GET led/mode') return say({ mode: this.mode, ...OK });
    if (what === 'POST led/mode') return this.become(sent, say);
    if (what === 'GET led/effects/current') return say({ effect_id: this.effect, ...OK });
    if (what === 'GET led/layout/full' && this.map) return say({ ...this.map, ...OK });
    return say('Resource not found.', 404);
  }
  login({ challenge }, say) {
    if (Buffer.from(challenge ?? '', 'base64').length !== 32) throw new Error('a challenge is 32 bytes');
    this.logins++;
    // The one before is of no use any more from now on.
    this.token = null;
    this.unverified = randomBytes(8).toString('base64');
    this.response = randomBytes(20).toString('hex');
    this.until = Date.now() + 1000 * this.lasts_s;
    say({
      authentication_token: this.unverified,
      authentication_token_expires_in: this.lasts_s,
      'challenge-response': this.response,
      ...OK,
    });
  }
  become({ mode, effect_id: effect }, say) {
    if (!['off', 'color', 'demo', 'movie', 'rt', 'effect', 'playlist'].includes(mode)) return say({ code: 1101 });
    this.mode = mode;
    if (effect !== undefined) this.effect = effect;
    this.parts = [];
    this.waitForPictures();
    return say(OK);
  }
  waitForPictures() {
    clearTimeout(this.alone);
    if (this.mode !== 'rt') return;
    this.alone = setTimeout(() => {
      this.mode = 'movie';
    }, PATIENT_MS).unref();
  }

  // ------------------------------------------------------------------ the pictures
  picture(message) {
    const key = message.subarray(1, 9).toString('base64');
    if (message[0] !== this.packets) return this.faults.push(`version ${message[0]}`);
    if (key !== this.token || this.mode !== 'rt') return undefined; // as if nobody had said anything
    const length = this.leds * BYTES_OF[this.kind];
    if (message[0] === 3) return this.part(message, length);
    const bytes = message.subarray(10);
    const isRight = message[9] === (message[0] === 1 ? this.leds : 0) && bytes.length === length;
    return isRight ? this.show(bytes) : this.faults.push(`${bytes.length} bytes, sign ${message[9]}`);
  }
  part(message, length) {
    const bytes = message.subarray(12);
    const number = message[11];
    const expected = Math.min(900, length - 900 * number);
    if (message[9] || message[10] || bytes.length !== expected) return this.faults.push(`part ${number}`);
    this.parts[number] = bytes;
    if (900 * (number + 1) < length) return undefined;
    const all = Buffer.concat(this.parts.filter(Boolean));
    this.parts = [];
    return all.length === length ? this.show(all) : undefined;
  }
  show(bytes) {
    this.waitForPictures();
    this.pictures.push({ at: performance.now(), bytes: Uint8Array.from(bytes) });
  }
}

/** A map as their app makes it: a spiral, `turns` times round and up. Every direction fills its range. */
export function mapOf(leds, turns = 6) {
  return {
    source: '3d',
    synthesized: false,
    uuid: '00000000-0000-0000-0000-000000000000',
    coordinates: Array.from({ length: leds }, (_, i) => {
      const height = i / (leds - 1);
      const angle = 2 * Math.PI * turns * height;
      return { x: (1 - height) * Math.cos(angle), y: height, z: (1 - height) * Math.sin(angle) };
    }),
  };
}
