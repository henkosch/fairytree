/* A pretended WLED, written from its documentation (https://kno.wled.ge) and its
 * source: how it is found, what it tells about itself, and when it shows what it
 * is sent. It can lose its power, and its owner can press the buttons of its app.
 */
import http from 'node:http';
import { DdpReceiver } from './fake-ddp.js';
import { bind } from './pretended-lights.js';

const SERVICE = '_wled._tcp.local';
const TYPE = { A: 1, PTR: 12, TXT: 16, SRV: 33 };
const label = text => Buffer.concat([Buffer.from([text.length]), Buffer.from(text)]);
const nameOf = text => Buffer.concat([...text.split('.').map(label), Buffer.from([0])]);
const uint16 = (...values) => Buffer.from(values.flatMap(value => [value >> 8, value & 255]));
/** The name that is written at this place already (RFC 1035, 4.1.4). */
const pointer = at => uint16(0xc000 | at);
const record = (name, type, data) =>
  Buffer.concat([name, uint16(type, 1), uint16(0, 10), uint16(data.length), data]); // 10 s: RFC 6762, 6.7

export class FakeWled extends DdpReceiver {
  constructor({ address, ports, mac = 'aabbccddee01', leds = 150, name = 'WLED' }) {
    super(leds);
    Object.assign(this, { address, mac, name });
    [this.mdnsPort, this.webPort, this.ddpPort] = ports;
    this.realtimeTimeout = 2500; // as it comes out of the box
    this.on = true;
    this.bri = 128;
    this.requests = []; // what was asked over HTTP
    this.start();
  }
  /** What a power cut makes of it: it starts with its own effect. */
  start() {
    this.live = false;
    this.lor = 0;
    this.sequence = undefined;
    this.stripBrightness = this.on ? this.bri : 0;
  }
  async power(on = true) {
    if (!on) {
      clearTimeout(this.realtime);
      this.sockets.forEach(socket => socket.close());
      this.web.closeAllConnections();
      await new Promise(done => this.web.close(done));
      this.sockets = [];
      return this;
    }
    this.start();
    const mdns = await bind(this.address, this.mdnsPort);
    const ddp = await bind(this.address, this.ddpPort);
    mdns.on('message', (packet, from) => this.hearQuestion(packet, from, mdns));
    ddp.on('message', packet => this.hearPicture(packet));
    this.sockets = [mdns, ddp];
    this.web = http.createServer((request, response) => this.answer(request, response));
    await new Promise((done, failed) => {
      this.web.once('error', failed);
      this.web.listen(this.webPort, this.address, done);
    });
    return this;
  }

  // ---------------------------------------------------------------- mDNS
  hearQuestion(packet, from, socket) {
    const question = packet.subarray(12);
    const name = nameOf(SERVICE);
    const isOurs = question.length === name.length + 4 && question.subarray(0, name.length).equals(name);
    const [flags, questions, ...others] = [2, 4, 6, 8, 10].map(at => packet.readUInt16BE(at));
    if (!isOurs || flags || questions !== 1 || others.some(Boolean)) return this.fault('not a question for WLED');
    if (question.readUInt16BE(name.length) !== TYPE.PTR) return this.fault('not a question for a service');
    if (question.readUInt16BE(name.length + 2) !== 0x8001) return this.fault('does not ask for a direct answer');
    const header = Buffer.concat([packet.subarray(0, 2), uint16(0x8400, 1, 1, 0, 3)]);
    const service = 12; // where its name is in the answer
    const instance = Buffer.concat([label(`wled-${this.mac.slice(-6)}`), pointer(service)]);
    const pointed = 12 + question.length + 12;
    const host = nameOf(`wled-${this.mac.slice(-6)}.local`);
    const answer = Buffer.concat([
      header,
      question.subarray(0, -2),
      uint16(1),
      record(pointer(service), TYPE.PTR, instance),
      record(pointer(pointed), TYPE.SRV, Buffer.concat([uint16(0, 0, 80), host])),
      record(pointer(pointed), TYPE.TXT, label(`mac=${this.mac}`)),
      record(host, TYPE.A, Buffer.from(this.address.split('.').map(Number))),
    ]);
    socket.send(answer, from.port, from.address);
  }

  // ------------------------------------------------------------ its JSON address
  answer(request, response) {
    this.requests.push(`${request.method} ${request.url}`);
    const send = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (request.method === 'POST' && request.url === '/json/state') {
      let text = '';
      request.on('data', piece => {
        text += piece;
      });
      request.on('end', () => {
        const told = JSON.parse(text);
        // stateUpdated() in led.cpp: without that it fades from its own brightness.
        if (told.on === false && this.live && told.tt !== 0) this.fault('its own effect is seen while it fades out');
        this.change(told);
        send(200, { success: true });
      });
      return undefined;
    }
    const pages = { '/json/info': this.info(), '/json/state': this.state(), '/json/si': { state: this.state(), info: this.info() } };
    return pages[request.url] ? send(200, pages[request.url]) : send(501, { error: 4 });
  }
  info() {
    const leds = { count: this.leds, pwr: 0, fps: 42, maxpwr: 850, maxseg: 32, lc: 1, rgbw: false };
    const { mac, name, live } = this;
    return { ver: '0.15.0', leds, name, udpport: 21324, live, lm: live ? 'DDP' : '', lip: '', brand: 'WLED', product: 'FOSS', mac };
  }
  state() {
    return { on: this.on, bri: this.bri, transition: 7, ps: -1, pl: -1, lor: this.lor, mainseg: 0, seg: [{ id: 0, start: 0, stop: this.leds }] };
  }
  /** As its app or anybody else can: { on, bri, lor, live }. */
  change({ on, bri, lor, live }) {
    if (bri !== undefined) this.bri = bri;
    if (on !== undefined) this.on = on;
    if (on !== undefined || bri !== undefined) this.stripBrightness = this.on ? this.bri : 0;
    if (lor !== undefined) this.lor = lor;
    if (live === false) this.leaveRealtime();
  }

  // ------------------------------------------------------------------ live
  /** realtimeLock() in udp.cpp: a strip that was off lights up. */
  hearPicture(packet) {
    if (!this.live && !this.lor && this.stripBrightness === 0) this.stripBrightness = this.bri;
    this.live = true;
    clearTimeout(this.realtime);
    this.realtime = setTimeout(() => this.leaveRealtime(), this.realtimeTimeout);
    const shown = this.frames.length;
    this.hearDdp(packet);
    if (this.lor) this.frames.length = shown; // its owner sees something else
  }
  /** exitRealtime(): back to what it did before. */
  leaveRealtime() {
    if (!this.live) return;
    clearTimeout(this.realtime);
    this.live = false;
    if (this.lor === 1) this.lor = 0;
    this.stripBrightness = this.on ? this.bri : 0;
  }
  /** Whether somebody in the room sees our pictures. */
  get isLit() {
    return this.live && !this.lor && this.stripBrightness > 0;
  }
}
