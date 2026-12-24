/* A pretended MQTT broker that takes the specification at its word: whoever breaks a rule of MQTT 3.1.1 is thrown
 * out, and the rule is noted in `faults` with its number.
 * http://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html
 *
 * It is only here on this computer, for the tests of server/home-assistant/mqtt/ and server/home-assistant/.
 */
import net from 'node:net';
import tls from 'node:tls';

const KINDS = { CONNECT: 1, CONNACK: 2, PUBLISH: 3, SUBSCRIBE: 8, SUBACK: 9, PINGREQ: 12, PINGRESP: 13, DISCONNECT: 14 };
const LEVEL = 4;
const NOT_SUPPORTED = 1;
const BAD_ID = 2;
const NOT_AUTHORIZED = 5;
const REFUSED_FILTER = 0x80;
const strictText = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** What is no text, as a picture, stays bytes. */
function textOrBytes(bytes) {
  try {
    return strictText.decode(bytes);
  } catch {
    return Buffer.from(bytes);
  }
}

class Fault extends Error {}
/** A rule of the specification, by its number there. */
function must(isFine, rule, what) {
  if (!isFine) throw new Fault(`[MQTT-${rule}] ${what}`);
}

/** Reads the fields of a packet one after the other, and knows whether any byte is missing or left over. */
class Fields {
  constructor(bytes) {
    this.bytes = bytes;
    this.at = 0;
  }
  take(count) {
    must(this.at + count <= this.bytes.length, '4.8.0-1', 'the packet is shorter than it says');
    this.at += count;
    return this.bytes.subarray(this.at - count, this.at);
  }
  byte() {
    return this.take(1)[0];
  }
  number() {
    return this.take(2).readUInt16BE(0);
  }
  binary() {
    return this.take(this.number());
  }
  text() {
    const bytes = this.binary();
    let text;
    try {
      text = strictText.decode(bytes);
    } catch {
      throw new Fault('[MQTT-1.5.3-1] a text that is not UTF-8');
    }
    must(!text.includes('\0'), '1.5.3-2', 'a zero letter in a text');
    return text;
  }
  rest() {
    return this.take(this.bytes.length - this.at);
  }
  get isOver() {
    return this.at === this.bytes.length;
  }
}

/** Cuts the first packet off: { kind, flags, body, rest }, or null if it is not complete. */
function cut(bytes) {
  let size = 0;
  for (let i = 1; i <= 4; i++) {
    if (i >= bytes.length) return null;
    size += (bytes[i] & 127) * 128 ** (i - 1);
    if (bytes[i] < 128) {
      const start = i + 1;
      const end = start + size;
      if (bytes.length < end) return null;
      return { kind: bytes[0] >> 4, flags: bytes[0] & 15, body: bytes.subarray(start, end), rest: bytes.subarray(end) };
    }
  }
  throw new Fault('[MQTT-2.2.3] a length of more than four bytes');
}
function lengthBytes(size) {
  const bytes = [];
  let rest = size;
  for (; rest > 127; rest >>= 7) bytes.push((rest & 127) | 128);
  return [...bytes, rest];
}
const packet = (kind, flags, body) =>
  Buffer.concat([Buffer.from([(kind << 4) | flags, ...lengthBytes(body.length)]), Buffer.from(body)]);
const withLength = text => {
  const bytes = Buffer.from(text);
  return Buffer.concat([Buffer.from([bytes.length >> 8, bytes.length & 255]), bytes]);
};

function checkFilter(filter) {
  must(filter.length > 0, '4.7.3-1', 'an empty filter');
  const levels = filter.split('/');
  levels.forEach((level, i) => {
    must(!level.includes('#') || (level === '#' && i === levels.length - 1), '4.7.1-2', `# in the middle: ${filter}`);
    must(!level.includes('+') || level === '+', '4.7.1-3', `+ is not a whole level: ${filter}`);
  });
}
/** Whether a topic is one of those that a filter means (4.7). */
export function fits(filter, topic) {
  if (topic.startsWith('$') && /^[+#]/.test(filter)) return false;
  const wanted = filter.split('/');
  const levels = topic.split('/');
  for (const [i, level] of wanted.entries()) {
    if (level === '#') return true;
    if (i >= levels.length || (level !== '+' && level !== levels[i])) return false;
  }
  return wanted.length === levels.length;
}
/** What a client says of itself, read as strictly as 3.1 says it. Null if it speaks another version. */
function readConnect(fields) {
  must(fields.text() === 'MQTT', '3.1.2-1', 'the name of the protocol');
  if (fields.byte() !== LEVEL) return null;
  const flags = fields.byte();
  const keepAlive_s = fields.number();
  const has = bit => (flags & bit) !== 0;
  const willQuality = (flags >> 3) & 3;
  must(!has(1), '3.1.2-3', 'the reserved flag');
  must(has(4) || (!willQuality && !has(32)), '3.1.2-11', 'flags of a will without a will');
  must(willQuality !== 3, '3.1.2-14', 'the quality of the will');
  must(has(128) || !has(64), '3.1.2-22', 'a password without a name');
  const id = fields.text();
  must(id || has(2), '3.1.3-7', 'no id and no clean session');
  const will = has(4) ? { topic: fields.text(), text: fields.binary().toString(), retain: has(32) } : null;
  must(!will || (will.topic && !/[+#]/.test(will.topic)), '3.3.2-2', 'the topic of the will');
  const name = has(128) ? fields.text() : null;
  const password = has(64) ? fields.binary().toString() : null;
  must(fields.isOver, '3.1.4-1', 'something is left over at the end');
  return { id, name, password, keepAlive_s, clean: has(2), will };
}

export class StrictBroker {
  /**
   * users     { name: password }; null lets everybody in
   * secure    { key, cert }: only encrypted connections
   * mayRead   whether a user may subscribe to a filter
   * answer    another answer to everybody who connects than the right one (3.2.2.3)
   */
  constructor({ users = null, secure = null, mayRead = () => true, answer = null } = {}) {
    Object.assign(this, { users, secure, mayRead, answer });
    this.address = '127.0.0.1';
    this.port = 0;
    this.faults = []; // rules that somebody broke
    this.heard = []; // { topic, text, retain } of everything that a client published
    this.connects = []; // what every client said of itself
    this.retained = new Map(); // topic -> text
    this.clients = new Set();
    this.listeners = []; // [{ filter, tell }]: other programs, in the test itself
    this.isDumb = false; // it takes everything, and answers nothing
    this.inPieces = false; // it sends every byte by itself
  }

  // -------------------------------------------------------- as a program
  /** Begins to listen; at the same port as before, if it did already. */
  async start() {
    const serve = socket => this.serve(socket);
    this.server = this.secure ? tls.createServer(this.secure, serve) : net.createServer(serve);
    this.server.on('tlsClientError', () => {});
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, this.address, resolve);
    });
    this.port = this.server.address().port;
    return this;
  }
  /** Gone in a moment, as when the power fails. `keeps`: whether it knows afterwards what it has retained. */
  async stop({ keeps = true } = {}) {
    if (!keeps) this.retained.clear();
    const clients = [...this.clients];
    this.clients.clear(); // so nobody's will is read
    const closed = new Promise(resolve => this.server.close(resolve));
    for (const client of clients) {
      clearTimeout(client.silence);
      client.socket.destroy();
    }
    await closed;
  }
  /** Throws everybody out, as when the network fails: their wills count. */
  throwOut() {
    for (const client of [...this.clients]) client.socket.destroy();
  }

  // ------------------------------------------------------- one connection
  serve(socket) {
    const client = { socket, about: null, filters: [], silence: null, bytes: Buffer.alloc(0) };
    this.clients.add(client);
    socket.on('error', () => {});
    socket.on('close', () => this.lost(client));
    socket.on('data', piece => {
      if (this.isDumb) return;
      try {
        this.read(client, piece);
      } catch (e) {
        if (!(e instanceof Fault)) throw e;
        this.faults.push(e.message);
        socket.destroy();
      }
    });
  }
  read(client, piece) {
    client.bytes = Buffer.concat([client.bytes, piece]);
    for (let next = cut(client.bytes); next && !client.isOver; next = cut(client.bytes)) {
      client.bytes = next.rest;
      this.take(client, next);
      this.awaitNext(client);
    }
  }
  /** One and a half times the silence that was promised, then it is over. */
  awaitNext(client) {
    clearTimeout(client.silence);
    if (client.isOver || !client.about?.keepAlive_s) return;
    client.silence = setTimeout(() => {
      this.faults.push('[MQTT-3.1.2-24] silent for longer than promised');
      client.socket.destroy();
    }, 1500 * client.about.keepAlive_s);
  }
  lost(client) {
    clearTimeout(client.silence);
    if (!this.clients.delete(client)) return;
    const { will } = client.about ?? {};
    if (will) this.publish(will.topic, will.text, { retain: will.retain });
  }

  take(client, { kind, flags, body }) {
    const fields = new Fields(body);
    if (!client.about) {
      must(kind === KINDS.CONNECT, '3.1.0-1', 'the first packet is not CONNECT');
      must(flags === 0, '2.2.2-1', 'flags of CONNECT');
      this.letIn(client, readConnect(fields));
      return;
    }
    must(kind !== KINDS.CONNECT, '3.1.0-2', 'a second CONNECT');
    if (kind === KINDS.PUBLISH) this.takePublished(fields, flags);
    else if (kind === KINDS.SUBSCRIBE) this.takeSubscribe(client, fields, flags);
    else {
      must(kind === KINDS.PINGREQ || kind === KINDS.DISCONNECT, '2.2.1', `a client does not send ${kind}`);
      must(flags === 0 && fields.isOver, '2.2.2-1', `flags or content of ${kind}`);
      if (kind === KINDS.PINGREQ) this.send(client, packet(KINDS.PINGRESP, 0, []));
      else this.takeGoodbye(client);
    }
  }
  letIn(client, about) {
    if (!about) {
      this.answerConnect(client, NOT_SUPPORTED);
      return;
    }
    const { will, ...said } = about;
    this.connects.push(said);
    const code = this.answerTo(about);
    if (code === 0) {
      this.takeOver(about.id);
      client.about = about;
    }
    this.answerConnect(client, code);
  }
  answerTo({ id, name, password }) {
    // Only ids like these have to be taken by every broker (3.1.3-5).
    if (!/^[0-9a-zA-Z]{1,23}$/.test(id)) return BAD_ID;
    if (this.answer !== null) return this.answer;
    const isKnown = !this.users || (Object.hasOwn(this.users, name ?? '') && this.users[name] === password);
    // As Mosquitto does it, which says "not authorized" to a wrong password.
    return isKnown ? 0 : NOT_AUTHORIZED;
  }
  /** Of two with the same id the older one has to go (3.1.4-2). */
  takeOver(id) {
    for (const other of [...this.clients].filter(one => one.about?.id === id)) {
      other.socket.destroy();
      this.lost(other);
    }
  }
  answerConnect(client, code) {
    this.send(client, packet(KINDS.CONNACK, 0, [0, code]));
    if (code) this.end(client);
  }
  takeGoodbye(client) {
    client.about.will = null;
    this.end(client);
  }
  end(client) {
    client.isOver = true;
    client.socket.end();
  }
  takePublished(fields, flags) {
    const quality = (flags >> 1) & 3;
    const retain = (flags & 1) !== 0;
    must(quality !== 3, '3.3.1-4', 'quality 3');
    must(quality > 0 || !(flags & 8), '3.3.1-2', 'DUP without a quality');
    if (quality) throw new Fault('this broker knows quality 0 only');
    const topic = fields.text();
    must(topic.length > 0, '4.7.3-1', 'an empty topic');
    must(!/[+#]/.test(topic), '3.3.2-2', `wildcards in ${topic}`);
    const text = textOrBytes(fields.rest());
    this.heard.push({ topic, text, retain });
    this.publish(topic, text, { retain });
  }
  takeSubscribe(client, fields, flags) {
    must(flags === 2, '3.8.1-1', 'flags of SUBSCRIBE');
    const number = fields.number();
    const wishes = [];
    must(number !== 0, '2.3.1-1', 'no number');
    while (!fields.isOver) {
      const filter = fields.text();
      checkFilter(filter);
      must(fields.byte() <= 2, '3-8.3-4', 'the quality asked for');
      wishes.push(filter);
    }
    must(wishes.length > 0, '3.8.3-3', 'no filter');
    const granted = wishes.filter(filter => this.mayRead(filter, client.about.name));
    client.filters = [...new Set([...client.filters, ...granted])];
    const codes = wishes.map(filter => (granted.includes(filter) ? 0 : REFUSED_FILTER));
    this.send(client, packet(KINDS.SUBACK, 0, [number >> 8, number & 255, ...codes]));
    for (const [topic, text] of this.retained) {
      if (granted.some(filter => fits(filter, topic))) this.sendMessage(client, topic, text, true);
    }
  }

  // ------------------------------------------------------------- messages
  /** Something is published, by a client or by the test itself. */
  publish(topic, text, { retain = false } = {}) {
    if (retain && text) this.retained.set(topic, text);
    else if (retain) this.retained.delete(topic);
    for (const { filter, tell } of this.listeners) if (fits(filter, topic)) tell(topic, text);
    for (const client of this.clients) {
      if (client.filters.some(filter => fits(filter, topic))) this.sendMessage(client, topic, text, false);
    }
  }
  /** Another program that wants to hear something; it gets what is retained, too. */
  listen(filter, tell) {
    this.listeners.push({ filter, tell });
    for (const [topic, text] of [...this.retained]) if (fits(filter, topic)) tell(topic, text);
  }
  sendMessage(client, topic, text, isRetained) {
    const body = Buffer.concat([withLength(topic), Buffer.from(text)]);
    this.send(client, packet(KINDS.PUBLISH, isRetained ? 1 : 0, body));
  }
  /** What is sent meanwhile arrives together, as from a real broker that has several messages at once. */
  inOnePiece(work) {
    const sockets = [...this.clients].map(({ socket }) => socket);
    for (const socket of sockets) socket.cork();
    work();
    for (const socket of sockets) socket.uncork();
  }
  send(client, bytes) {
    if (this.isDumb || client.socket.destroyed) return;
    if (!this.inPieces) client.socket.write(bytes);
    else for (const byte of bytes) client.socket.write(Buffer.from([byte]));
  }
}
