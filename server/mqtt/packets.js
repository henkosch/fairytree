/* The packets of MQTT 3.1.1, as far as they are needed here: http://docs.oasis-open.org/mqtt/mqtt/v3.1.1/
 * (the numbers in brackets are its chapters).
 *
 * Everything is sent "at most once" (quality of service 0): on one connection nothing gets lost, and after a new
 * one everything is said again anyway (client.js).
 */

/** The kinds of packets (2.2.1). */
const CONNECT = 1, PUBLISH = 3, SUBSCRIBE = 8, PINGREQ = 12, DISCONNECT = 14;
export const KIND = { CONNACK: 2, PUBLISH, SUBACK: 9, PINGRESP: 13 };

const PROTOCOL = 'MQTT', LEVEL = 4;      // 3.1.2: that is version 3.1.1
/** What a client says of itself when it connects (3.1.2.3). */
const FLAG = { NAME: 0x80, PASSWORD: 0x40, WILL_RETAINED: 0x20, WILL: 0x04, CLEAN_SESSION: 0x02 };
const RETAIN = 0x01;                     // 3.3.1
const SUBSCRIBE_FLAGS = 0x02;            // 3.8.1: it has to be that
const AT_MOST_ONCE = 0;
const LONGEST_TEXT = 0xffff;             // bytes: the length before a text has two
/** Nothing that is meant for a tree is longer. What is, goes by unread. */
const LARGEST = 100e3;

/** Somebody at the other end does not speak MQTT, or not as it was agreed. */
export class NotMqtt extends Error {}

const twoBytes = number => Buffer.from([number >> 8, number & 0xff]);
/** A text with its length before it (1.5.3). */
function text(value) {
  const bytes = Buffer.from(value, 'utf8');
  if (bytes.length > LONGEST_TEXT) throw new Error('too long for MQTT');
  return Buffer.concat([twoBytes(bytes.length), bytes]);
}
/** A length in seven bits a byte, the lowest first; the eighth says that another byte follows (2.2.3). */
function lengthOf(size) {
  const bytes = [];
  let rest = size;
  do {
    const isLast = rest < 128;
    bytes.push(isLast ? rest : (rest % 128) | 128);
    rest = Math.floor(rest / 128);
  } while (rest > 0);
  return Buffer.from(bytes);
}
function packet(kind, flags, ...parts) {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([(kind << 4) | flags]), lengthOf(body.length), body]);
}

/** The first packet of a connection. `will` ({ topic, text }) is what the broker says to everybody, and keeps, if
 * this client is gone without a word. Without a name there is no password: MQTT 3.1.1 does not have that. */
export function connectPacket({ id, name, password = null, will, keepAlive_s }) {
  const hasPassword = !!name && password !== null;
  const flags = FLAG.CLEAN_SESSION | FLAG.WILL | FLAG.WILL_RETAINED
    | (name ? FLAG.NAME : 0) | (hasPassword ? FLAG.PASSWORD : 0);
  const texts = [id, will.topic, will.text, ...(name ? [name] : []), ...(hasPassword ? [password] : [])];
  return packet(CONNECT, 0, text(PROTOCOL), Buffer.from([LEVEL, flags]), twoBytes(keepAlive_s), ...texts.map(text));
}
/** `message` is a text, or bytes. `retain`: the broker keeps it for everybody who asks later. An empty one that is retained deletes what was kept. */
export const publishPacket = (topic, message, { retain = false } = {}) => (
  packet(PUBLISH, retain ? RETAIN : 0, text(topic), Buffer.from(message))
);
/** Asks for everything whose topic fits one of the filters. The answer comes with the same number. */
export function subscribePacket(number, filters) {
  const wishes = filters.flatMap(filter => [text(filter), Buffer.from([AT_MOST_ONCE])]);
  return packet(SUBSCRIBE, SUBSCRIBE_FLAGS, twoBytes(number), ...wishes);
}
export const PING = packet(PINGREQ, 0);
export const GOODBYE = packet(DISCONNECT, 0);

/** What a published packet says: { topic, text, isRetained }. `isRetained`: it was said some time ago, and kept. */
export function readPublished({ flags, body }) {
  const quality = (flags >> 1) & 3, start = body.length < 2 ? Infinity : 2 + body.readUInt16BE(0);
  // Nobody asked for a quality that needs an answer.
  if (start > body.length || quality !== AT_MOST_ONCE) throw new NotMqtt('a message that was not asked for');
  return { topic: body.toString('utf8', 2, start), text: body.toString('utf8', start), isRetained: !!(flags & RETAIN) };
}

/** The first bytes of a packet: { kind, flags, start, size }, `start` being where its content begins. Null if
 * there are not enough of them yet. */
function headOf(bytes) {
  let size = 0;
  for (let i = 1; i < bytes.length; i++) {
    size += (bytes[i] & 127) * 128 ** (i - 1);
    if (bytes[i] < 128) return { kind: bytes[0] >> 4, flags: bytes[0] & 15, start: i + 1, size };
    if (i === 4) throw new NotMqtt('a length that cannot be');
  }
  return null;
}
/** Bytes come in pieces of any size. Returns what takes them, and calls `hear({ kind, flags, body })` with every
 * packet that is complete. */
export function openReader(hear) {
  let bytes = Buffer.alloc(0);
  let unread = 0;                        // so much is still to come of a packet that is too large
  return piece => {
    const skipped = Math.min(unread, piece.length);
    unread -= skipped;
    bytes = Buffer.concat([bytes, piece.subarray(skipped)]);
    for (let head = headOf(bytes); head; head = headOf(bytes)) {
      const { kind, flags, start, size } = head, end = start + size;
      if (size > LARGEST) {
        unread = Math.max(0, end - bytes.length);
        bytes = bytes.subarray(end);
      } else if (bytes.length < end) {
        return;
      } else {
        const body = bytes.subarray(start, end);
        bytes = bytes.subarray(end);
        hear({ kind, flags, body });
      }
    }
  };
}
