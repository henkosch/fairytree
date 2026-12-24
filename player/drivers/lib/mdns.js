/* Asks the network who offers a service: multicast DNS, RFC 6762.
 *
 * Usually one listens at port 5353 for the answers. On Windows (and beside
 * Avahi or Bonjour) that port is taken. A question from any other port is allowed
 * as well: the answer then comes straight back to it (section 6.7). The bit that
 * asks for such an answer (5.4) is set besides, for those that look at it only.
 */
import { isHomeAddress } from '../../../shared/node/home-addresses.js';
import { MOST_FOUND, onlyThese, openSocket, ownPlaces } from './network.js';

const GROUP = '224.0.0.251';
export const MDNS_PORT = 5353;
const TYPE = { A: 1, PTR: 12 };
const ANSWER_ME_DIRECTLY = 0x8000, INTERNET = 1;
const MOST_JUMPS = 20;                   // in a name; more would be a ring

function questionFor(service) {
  const header = Buffer.alloc(12), end = Buffer.alloc(5);
  header.writeUInt16BE(1, 4);            // one question
  const labels = service.split('.').map(label => Buffer.concat([Buffer.from([label.length]), Buffer.from(label)]));
  end.writeUInt16BE(TYPE.PTR, 1);        // after the zero that ends the name
  end.writeUInt16BE(ANSWER_ME_DIRECTLY | INTERNET, 3);
  return Buffer.concat([header, ...labels, end]);
}

/** Reads the name at a place: { name, end }. The end of a name may be written somewhere before (RFC 1035, 4.1.4). */
function nameAt(packet, start) {
  const labels = [];
  let at = start, end = null;
  for (let jumps = 0; jumps < MOST_JUMPS;) {
    const length = packet.readUInt8(at);
    if (length === 0) return { name: labels.join('.').toLowerCase(), end: end ?? at + 1 };
    if (length >= 0xc0) {
      end ??= at + 2;
      at = packet.readUInt16BE(at) & 0x3fff;
      jumps++;
    } else {
      labels.push(packet.toString('utf8', at + 1, at + 1 + length));
      at += 1 + length;
    }
  }
  throw new Error('a name without an end');
}
/** All records of an answer: [{ name, type, data }]. Throws if it is none. */
function recordsOf(packet) {
  const [questions, ...others] = [4, 6, 8, 10].map(at => packet.readUInt16BE(at));
  const records = [];
  let at = 12;
  for (let i = 0; i < questions; i++) at = nameAt(packet, at).end + 4;
  for (let left = others.reduce((a, b) => a + b); left > 0; left--) {
    const { name, end } = nameAt(packet, at), type = packet.readUInt16BE(end), length = packet.readUInt16BE(end + 8);
    at = end + 10 + length;
    records.push({ name, type, data: packet.subarray(end + 10, at) });
  }
  return records;
}
/** Where those are who offer the service, by an answer that came from `sender`. */
function addressesIn(packet, service, sender) {
  let records;
  try {
    records = recordsOf(packet);
  } catch (e) {
    return [];                           // no answer at all
  }
  if (!records.some(({ name, type }) => type === TYPE.PTR && name === service)) return [];
  const told = records.filter(({ type, data }) => type === TYPE.A && data.length === 4).map(({ data }) => data.join('.'));
  return told.length ? told : [sender];
}

/** One socket for each network of this computer, or the system would only ask in one of them. */
async function openAll() {
  if (onlyThese().length) return [{ socket: await openSocket(), to: onlyThese() }];
  const opened = await Promise.allSettled(ownPlaces().map(async ({ address }) => {
    const socket = await openSocket({ address });
    try {
      socket.setMulticastInterface(address);
      socket.setMulticastTTL(255);       // section 11
    } catch (e) {
      socket.close();                    // that network has just gone
      throw e;
    }
    return { socket, to: [GROUP] };
  }));
  return opened.filter(({ status }) => status === 'fulfilled').map(({ value }) => value);
}

/** Calls `found(address)` once for every address at home where the service ('_wled._tcp.local') is offered. Resolves
 * after `timeout` milliseconds. An answer may name any address there is, and whoever calls this will ask there. */
export async function lookFor(service, { timeout, port = MDNS_PORT, found }) {
  const known = new Set(), sockets = await openAll(), question = questionFor(service);
  function hear(packet, { address: sender }) {
    for (const address of addressesIn(packet, service, sender)) {
      if (known.has(address) || known.size === MOST_FOUND || !isHomeAddress(address)) continue;
      known.add(address);
      found(address);
    }
  }
  for (const { socket } of sockets) socket.on('message', hear);
  // Twice, because Wi-Fi may lose one.
  for (let i = 0; i < 2; i++) {
    for (const { socket, to } of sockets) for (const address of to) socket.send(question, port, address, () => {});
    await new Promise(done => setTimeout(done, timeout / 2));
  }
  for (const { socket } of sockets) socket.close();
}
