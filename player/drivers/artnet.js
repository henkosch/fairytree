/* Art-Net 4, the other way to send DMX over the network. Its controllers are
 * called nodes there. Art-Net (TM), designed by and copyright Artistic Licence;
 * https://art-net.org.uk/downloads/art-net.pdf, where all names below are explained.
 *
 * Nodes can be asked who they are (ArtPoll), and answer to port 6454, whoever
 * asks from wherever. Only one process on a computer can listen there: that is
 * the server, the only one that calls discover() and health(). The players only
 * send. If another program has the port, or the node never answers (simple ones
 * do not), it is played on all the same, and said that nobody can tell.
 *
 * ArtSync, which makes nodes show several universes in the same moment, is left
 * out: it has to be shouted to the whole network, where other lights would obey
 * it too, and what it could mend is a thousandth of a second.
 */
import { isHomeAddress } from '../../shared/node/home-addresses.js';
import { inOrder } from './lib/colour-order.js';
import { MOST_FOUND, REPEATED, broadcastOf, onlyThese, openSocket, ownPlaces, sent } from './lib/network.js';
import { ADDRESS, LEDS, ORDER, valuesOf, wrong } from './lib/settings.js';
import { CHANNEL, SIZE, occupied, partsOf } from './lib/universes.js';

/** Where nodes listen, and where we do: the same, but for the tests, which have both on one computer. */
function port(which) {
  const [node, reply] = (process.env.ARTNET_PORTS || '6454,6454').split(',').map(Number);
  return { node, reply }[which];
}

const NAME = Buffer.from('Art-Net\0', 'latin1');
const OP = { poll: 0x2000, reply: 0x2100, dmx: 0x5000 };
const VERSION = 14;
const LAST_UNIVERSE = 0x7fff;            // 15 bits: net, sub-net and universe, read as one number
/** Where things are in an ArtPollReply. */
const REPLY = { net: 18, subNet: 19, shortName: 26, longName: 44, types: 174, outputs: 190, mac: 201, length: 207 };
const MOST_REPLIES = 10 * MOST_FOUND;     // to one question: a node with many outputs sends several
const PORTS = [0, 1, 2, 3];               // in one reply
const IS_OUTPUT = 0x80;

/** A packet of that kind, with room for so many bytes after the version. */
function packetOf(op, length) {
  const packet = Buffer.alloc(12 + length);
  NAME.copy(packet);
  packet.writeUInt16LE(op, 8);
  packet.writeUInt16BE(VERSION, 10);
  return packet;
}

// ---------------------------------------------------------------- asking
const POLL = packetOf(OP.poll, 2);       // both bytes 0: one answer, and no diagnostics
let listener = null;                     // a promise of the socket that hears all replies
const questions = new Set();             // waiting for replies: functions
const lastHeard = new Map();             // address of a string -> when it last answered; of nobody else
function listen() {
  listener ??= openSocket({ port: port('reply') }).then(socket => {
    socket.unref();
    socket.on('message', (packet, { address }) => hear(packet, address));
    return socket;
  });
  listener.catch(() => {
    listener = null;                     // the next question tries again
  });
  return listener;
}
function hear(packet, address) {
  const isReply = packet.length >= REPLY.length && packet.subarray(0, 8).equals(NAME) && packet.readUInt16LE(8) === OP.reply;
  if (!isReply) return;
  if (lastHeard.has(address)) lastHeard.set(address, performance.now());
  for (const question of questions) question(packet, address);
}
/** Asks at these addresses, and collects { packet, address } of the replies until `timeout`, or until `isEnough`. */
async function ask(addresses, timeout, isEnough = () => false) {
  const socket = await listen(), replies = [];
  await new Promise(resolve => {
    const timer = setTimeout(end, timeout);
    function end() {
      clearTimeout(timer);
      questions.delete(question);
      resolve();
    }
    function question(packet, address) {
      if (replies.length < MOST_REPLIES) replies.push({ packet, address });
      if (isEnough(address)) end();
    }
    questions.add(question);
    for (const address of addresses) socket.send(POLL, port('node'), address, () => {});
  });
  return replies;
}

// ---------------------------------------------------------------- finding
const textAt = (packet, at, length) => packet.toString('utf8', at, at + length).split('\0')[0].trim();
/** The numbers of the universes that a reply says are put out to lights. */
function outputsIn(packet) {
  const first = packet[REPLY.net] << 8 | packet[REPLY.subNet] << 4;
  const isOutput = i => packet[REPLY.types + i] & IS_OUTPUT;
  return PORTS.filter(isOutput).map(i => first | packet[REPLY.outputs + i] & 15);
}
function macIn(packet) {
  const mac = packet.subarray(REPLY.mac, REPLY.mac + 6);
  return mac.some(Boolean) ? [...mac].map(byte => byte.toString(16).padStart(2, '0')).join(':') : null;
}
/** One entry for each node: with many outputs it sends several replies. A desk, which has none, is no lights. */
function nodesIn(replies) {
  const nodes = new Map();
  for (const { packet, address } of replies) {
    const universe = Math.min(...outputsIn(packet)), known = nodes.get(address);
    if (universe === Infinity || known?.universe <= universe) continue;
    const name = textAt(packet, REPLY.longName, 64) || textAt(packet, REPLY.shortName, 18) || 'Art-Net';
    nodes.set(address, { id: macIn(packet), name, address, leds: null, universe });
  }
  return [...nodes.values()];
}
const everybody = () => (onlyThese().length ? onlyThese() : ownPlaces().map(broadcastOf));

async function discover({ timeout = 3000, address } = {}) {
  try {
    if (address) return nodesIn(await ask([address], timeout, from => from === address));
    return nodesIn(await ask(everybody(), timeout)).filter(node => isHomeAddress(node.address)).slice(0, MOST_FOUND);
  } catch (e) {
    // Not said as `EADDRINUSE`: that would mean that nothing can be played either.
    throw e.code === 'EADDRINUSE' ? new Error(`another program listens at port ${port('reply')}`) : e;
  }
}

// -------------------------------------------------------------- one string
const AT_SEQUENCE = 12, AT_DATA = 18;    // in ArtDmx

/** What a universe is sent as. The number of channels has to be even. */
function emptyPacket({ universe, skip, from, to }) {
  const channels = skip + to - from, length = channels + channels % 2;
  const packet = packetOf(OP.dmx, AT_DATA - 12 + length);
  packet.writeUInt16LE(universe, 14);    // SubUni and Net
  packet.writeUInt16BE(length, 16);
  return packet;
}

function openString(values, socket) {
  const { address, id, leds, order } = values, ordered = inOrder(order);
  const universes = partsOf(values).map(part => ({ ...part, empty: emptyPacket(part) }));
  let sequence = 0;                      // 1..255, one more for every picture; 0 would mean that nobody counts
  let canAnswer = !!id;                  // it has told its id, or has answered since
  let askedAt = performance.now();

  function paint(frame) {
    const colours = ordered(frame);
    sequence = sequence % 255 + 1;
    for (const { empty, skip, from, to } of universes) {
      const packet = Buffer.from(empty);             // a copy: the one before may still be on its way out
      packet[AT_SEQUENCE] = sequence;
      packet.set(colours.subarray(from, to), AT_DATA + skip);
      socket.send(packet, port('node'), address, () => {});
    }
  }
  const nobodyCanTell = { ok: true, detail: '', unsure: true };
  return {
    leds,
    fps: 30,                             // nodes take 44 at least
    async start() {},
    paint,
    /** Many nodes keep the last picture for ever, so it has to be a dark one. */
    async stop() {
      for (let i = 0; i < REPEATED; i++) paint(new Uint8Array(leds * 3));
      await sent();
    },
    /** A node may wait for a second before it answers: a reply that came too late for one question counts for the next. */
    async health({ timeout = 1000 } = {}) {
      if (!lastHeard.has(address)) lastHeard.set(address, -Infinity);
      const before = askedAt;
      askedAt = performance.now();
      try {
        await ask([address], timeout, from => from === address);
      } catch (e) {
        return nobodyCanTell;            // another program listens here
      }
      const hasAnswered = lastHeard.get(address) > before;
      canAnswer ||= hasAnswered;
      if (!canAnswer) return nobodyCanTell;
      return { ok: hasAnswered, detail: hasAnswered ? '' : 'no answer' };
    },
    close: () => socket.close(),
  };
}

const settings = [
  ADDRESS,
  { key: 'id', label: { en: 'Device id', de: 'Geräte-ID', hu: 'Eszközazonosító' } },
  LEDS,
  {
    key: 'universe',
    label: { en: 'First universe', de: 'Erstes Universum', hu: 'Első univerzum' },
    note: {
      en: 'As on the controller’s own page; many begin with 0. If it shows net, sub-net and universe: 256 × net + 16 × sub-net + universe. After every 170 LEDs the next number follows by itself.',
      de: 'Wie auf der Webseite des Controllers; viele beginnen mit 0. Wenn dort Net, Sub-Net und Universum stehen: 256 × Net + 16 × Sub-Net + Universum. Nach jeweils 170 LEDs folgt von selbst die nächste Nummer.',
      hu: 'Ugyanaz a szám, amely a vezérlő weboldalán áll; sok vezérlő 0-val kezdi. Ha netet, sub-netet és univerzumot mutat: 256 × net + 16 × sub-net + univerzum. 170 égőnként magától a következő szám jön.',
    },
    from: 0, to: LAST_UNIVERSE, preset: 0,
  },
  CHANNEL,
  SIZE,
  ORDER,
];

export default {
  id: 'artnet',
  name: { en: 'Art-Net controller', de: 'Art-Net-Controller', hu: 'Art-Net-vezérlő' },
  settings,
  expert: true,
  help: {
    en: [
      'Open the controller’s own page and choose “Art-Net” as its input.',
      'Note the number of the first universe there, and set how many LEDs hang on the output, 170 to a universe.',
      'Search again. If it does not show up, add it by its IP address: some never answer, and shine all the same.',
    ],
    de: [
      'Öffne die Webseite des Controllers und wähle als Eingang „Art-Net“.',
      'Merk dir die Nummer des ersten Universums und stell dort ein, wie viele LEDs am Ausgang hängen, 170 je Universum.',
      'Such dann noch einmal. Erscheint er nicht, füge ihn mit seiner IP-Adresse hinzu: Manche antworten nie und leuchten trotzdem.',
    ],
    hu: [
      'Nyisd meg a vezérlő saját weboldalát, és bemenetnek válaszd az „Art-Net” lehetőséget.',
      'Jegyezd fel az első univerzum számát, és állítsd be ott, hány égő van a kimeneten, univerzumonként 170.',
      'Keress újra. Ha így sem jelenik meg, vedd fel az IP-címe alapján: némelyik soha nem válaszol, de attól még világít.',
    ],
  },
  occupies: config => occupied(valuesOf(settings, config)),
  discover,
  async open(config) {
    const values = valuesOf(settings, config), last = partsOf(values).at(-1).universe;
    if (last > LAST_UNIVERSE) throw wrong('universe', 'so many LEDs do not fit after that universe');
    return openString(values, await openSocket());
  },
};
