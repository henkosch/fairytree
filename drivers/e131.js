/* E1.31, also called sACN: the stage light standard DMX over the network, which
 * nearly every controller for LEDs understands. ANSI E1.31-2016; the numbers of
 * chapters and tables below are from there.
 *
 * These lights never answer, so nobody can tell whether they are well.
 */
import { createHash } from 'node:crypto';
import os from 'node:os';
import { inOrder } from './lib/colour-order.js';
import { REPEATED, onlyThese, openSocket, sent } from './lib/network.js';
import { ADDRESS, LEDS, ORDER, valuesOf, wrong } from './lib/settings.js';
import { CHANNEL, SIZE, occupied, partsOf } from './lib/universes.js';

const port = () => Number(process.env.SACN_PORT || 5568);          // another one for the tests

const SOURCE = 'Magic Fairy Tree';       // what a controller may show as the sender
const TERMINATED = 0x40;                 // 6.2.6: this source ends here. It has to be said three times
const LAST_UNIVERSE = 63999;             // 6.2.7
/** Where the fields are that change from packet to packet (table 1). */
const AT = { sequence: 111, options: 112, data: 126 };
/** Where the lengths of its three layers are, each of which counts from there to the end of the packet. */
const LAYERS = [16, 38, 115];

const settings = [
  {
    ...ADDRESS,
    required: false,
    note: {
      en: 'If you leave it empty, the picture goes to everybody on the network (multicast). With the address it runs more smoothly over Wi-Fi.',
      de: 'Wenn du sie leer lässt, geht das Bild an alle im Netzwerk (Multicast). Mit der Adresse läuft es im WLAN flüssiger.',
      hu: 'Ha üresen hagyod, a kép a hálózaton mindenkihez eljut (multicast). Wifin a cím megadásával simábban megy.',
    },
  },
  LEDS,
  {
    key: 'universe',
    label: { en: 'First universe', de: 'Erstes Universum', hu: 'Első univerzum' },
    note: {
      en: 'As on the controller’s own page. After every 170 LEDs the next number follows by itself.',
      de: 'Wie auf der Webseite des Controllers. Nach jeweils 170 LEDs folgt von selbst die nächste Nummer.',
      hu: 'Ugyanaz a szám, amely a vezérlő weboldalán áll. 170 égőnként magától a következő szám jön.',
    },
    from: 1, to: LAST_UNIVERSE, preset: 1,
  },
  CHANNEL,
  SIZE,
  ORDER,
  {
    key: 'priority',
    label: { en: 'Priority', de: 'Priorität', hu: 'Elsőbbség' },
    note: {
      en: 'Only matters if another program sends to the same lights: the higher number wins.',
      de: 'Nur wichtig, wenn noch ein anderes Programm an dieselbe Lichterkette sendet: Die höhere Zahl gewinnt.',
      hu: 'Csak akkor számít, ha más program is küld ugyanezeknek az égőknek: a nagyobb szám nyer.',
    },
    from: 0, to: 200, preset: 100, rare: true,
  },
];

/** Who sends, as 16 bytes that are the same every day (5.6): made of the computer's name and what is sent to. Each
 * string is a sender of its own, for each counts its own packets. */
function senderId(address, universe) {
  const id = createHash('sha256').update(`magic-fairy-tree ${os.hostname()} ${address} ${universe}`).digest();
  id[6] = id[6] & 0x0f | 0x80;           // a UUID of version 8, "made in our own way" (RFC 9562)
  id[8] = id[8] & 0x3f | 0x80;
  return id.subarray(0, 16);
}
/** The packet of one universe, all but its colours. `slots`: how many channels it carries. */
function emptyPacket({ cid, priority, universe, slots }) {
  const packet = Buffer.alloc(AT.data + slots);
  packet.writeUInt16BE(0x0010, 0);       // the length of what comes before the first layer
  packet.write('ASC-E1.17', 4, 'latin1');
  for (const at of LAYERS) packet.writeUInt16BE(0x7000 | packet.length - at, at);
  packet.writeUInt32BE(0x00000004, 18);  // VECTOR_ROOT_E131_DATA
  cid.copy(packet, 22);
  packet.writeUInt32BE(0x00000002, 40);  // VECTOR_E131_DATA_PACKET
  packet.write(SOURCE, 44, 'utf8');
  packet[108] = priority;
  packet.writeUInt16BE(universe, 113);
  packet[117] = 0x02;                    // VECTOR_DMP_SET_PROPERTY
  packet[118] = 0xa1;
  packet.writeUInt16BE(1, 121);
  packet.writeUInt16BE(slots + 1, 123);  // with the start code before them, which is 0 for light
  return packet;
}
/** Everybody who wants a universe listens at an address made of its number (9.3). */
const groupOf = universe => `239.255.${universe >> 8}.${universe & 255}`;
const everybody = universe => (onlyThese().length ? onlyThese() : [groupOf(universe)]);

function openString(values, socket) {
  const { address, leds, universe, order, priority } = values;
  const ordered = inOrder(order), cid = senderId(address ?? 'everybody', universe);
  const universes = partsOf(values).map(part => ({
    ...part,
    empty: emptyPacket({ cid, priority, universe: part.universe, slots: part.skip + part.to - part.from }),
    sequence: 0,
  }));
  function sendOne(one, colours, options) {
    const packet = Buffer.from(one.empty);           // a copy: the one before may still be on its way out
    packet[AT.sequence] = one.sequence;
    packet[AT.options] = options;
    packet.set(colours.subarray(one.from, one.to), AT.data + one.skip);
    one.sequence = (one.sequence + 1) % 256;
    for (const where of address ? [address] : everybody(one.universe)) socket.send(packet, port(), where, () => {});
  }
  const send = (colours, options = 0) => universes.forEach(one => sendOne(one, colours, options));

  return {
    leds,
    fps: 30,                             // the standard allows 44 (6.6.1)
    async start() {},
    paint: frame => send(ordered(frame)),
    /** Many controllers keep the last picture for ever, so it has to be a dark one. */
    async stop() {
      const dark = new Uint8Array(leds * 3);
      for (let i = 0; i < REPEATED; i++) send(dark);
      for (let i = 0; i < REPEATED; i++) send(dark, TERMINATED);
      await sent();
    },
    async health() { return { ok: true, detail: '', unsure: true }; },
    close: () => socket.close(),
  };
}

export default {
  id: 'e131',
  name: { en: 'E1.31 (sACN) controller', de: 'E1.31-Controller (sACN)', hu: 'E1.31- (sACN-) vezérlő' },
  settings,
  silent: true,
  expert: true,
  help: {
    en: [
      'Open the controller’s own page and choose “E1.31” or “sACN” as its input.',
      'Note the number of the first universe there, and set how many LEDs hang on the output, 170 to a universe.',
      'Enter the same numbers here, and the controller’s IP address.',
    ],
    de: [
      'Öffne die Webseite des Controllers und wähle als Eingang „E1.31“ oder „sACN“.',
      'Merk dir die Nummer des ersten Universums und stell dort ein, wie viele LEDs am Ausgang hängen, 170 je Universum.',
      'Trag hier dieselben Zahlen ein und die IP-Adresse des Controllers.',
    ],
    hu: [
      'Nyisd meg a vezérlő saját weboldalát, és bemenetnek válaszd az „E1.31” vagy „sACN” lehetőséget.',
      'Jegyezd fel az első univerzum számát, és állítsd be ott, hány égő van a kimeneten, univerzumonként 170.',
      'Itt add meg ugyanezeket a számokat és a vezérlő IP-címét.',
    ],
  },
  occupies: config => occupied(valuesOf(settings, config)),
  async discover() { return []; },
  async open(config) {
    const values = valuesOf(settings, config), last = partsOf(values).at(-1).universe;
    if (last > LAST_UNIVERSE) throw wrong('universe', 'so many LEDs do not fit after that universe');
    return openString(values, await openSocket());
  },
};
