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
import { isHomeAddress } from '../../shared/node/home-addresses.js';
import { MOST_FOUND } from './lib/network.js';

// Both can be set from outside, for the tests and for networks where the usual
// group address does not get through (then a list of addresses to ask). Looked up
// at every use, so a test that sets them late still never talks to real lights.
function port(which) {
  const [scan, reply, command] = (process.env.GOVEE_PORTS || '4001,4002,4003').split(',').map(Number);
  return { scan, reply, command }[which];
}
const everybody = () => (process.env.GOVEE_EVERYBODY || process.env.TREE_EVERYBODY || '239.255.255.250').split(',');

/** How many LEDs a model has, from its box. The strings do not say, so for others the owner is asked. */
const LEDS = { H80C4: 200, H6870: 250, H6871: 375 };

/** A frame says in one byte how many colours it has. A longer string gets fewer colours than it has LEDs, and has to
 * spread them over its length itself. Nobody has tried that on a real one yet: see docs/drivers.md. */
const MOST_COLOURS = 255;
/** So many LEDs next to each other get one colour: 1 on a string that is short enough. */
const sharingOf = leds => Math.ceil(leds / MOST_COLOURS);

// A string needs about 29 ms for one frame, keeps one more waiting and drops
// the rest (measured 2026-12-21), so this is the most it can take. 20 a second
// was tried and looked worse.
const FPS = 30;

// The LEDs stay dark below a few steps of red and blue, while green lights
// from 1 (measured with the levels pattern on 2026-12-19; blue needed 4, not 3). So dim colours
// turned green, and red or blue dropped out as a light faded. Each colour is
// lifted by its dead zone, so what the effect asks for is what the tree shows.
const DEAD_ZONE = [2, 0, 4];
const liftedBy = zone => value => (value ? Math.round(zone + value * (255 - zone) / 255) : 0);
const LIFTED = DEAD_ZONE.map(zone => Uint8Array.from({ length: 256 }, (_, value) => value).map(liftedBy(zone)));

/** For what must not get lost: Wi-Fi may lose one. */
const REPEATED = 3;
const sleep = ms => new Promise(done => setTimeout(done, ms));

// ---------------------------------------------------------------- talking
/** A lost message is normal here (Wi-Fi, a string without power): the next one gets through. */
const say = (socket, address, cmd, data) =>
  socket.send(JSON.stringify({ msg: { cmd, data } }), port(cmd === 'scan' ? 'scan' : 'command'), address, () => {});

let listener = null;                 // a promise of the socket that hears all replies
const questions = new Set();         // waiting for a reply: { cmd, address, hear }
function listen() {
  listener ??= new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.on('error', e => {
      listener = null;               // the next question opens it again
      socket.close();
      reject(e);
    });
    socket.on('message', (raw, from) => hear(raw, from.address));
    socket.bind(port('reply'), () => {
      socket.unref();
      resolve(socket);
    });
  });
  return listener;
}
/** Hands a reply to whoever asked for it. */
function hear(raw, address) {
  let msg = null;
  try {
    ({ msg } = JSON.parse(raw));
  } catch (e) {
    return;                          // not from these lights
  }
  for (const question of questions) {
    const isHis = !question.address || question.address === address;
    if (msg?.cmd === question.cmd && isHis) question.hear(msg.data || {}, address);
  }
}
/** The reply's data, or null if none came in time. */
async function ask(address, cmd, data, timeout) {
  const socket = await listen();
  return new Promise(resolve => {
    const question = { cmd, address };
    const done = reply => {
      clearTimeout(timer);
      questions.delete(question);
      resolve(reply);
    };
    const timer = setTimeout(done, timeout, null);
    question.hear = done;
    questions.add(question);
    say(socket, address, cmd, data);
  });
}

// ---------------------------------------------------------------- finding
function describe({ device, sku }, address) {
  return { id: device, name: `Govee ${sku}`, address, leds: LEDS[sku] ?? null };
}
const SCAN = { account_topic: 'reserve' };

async function discover({ timeout = 2000, address } = {}) {
  if (address) {
    const reply = await ask(address, 'scan', SCAN, timeout);
    return reply ? [describe(reply, address)] : [];
  }
  const socket = await listen(), found = new Map();
  function hearOne(reply, from) {
    if (isHomeAddress(from) && found.size < MOST_FOUND) found.set(from, describe(reply, from));
  }
  const question = { cmd: 'scan', hear: hearOne };
  questions.add(question);
  // Twice, because Wi-Fi may lose one.
  for (let i = 0; i < 2; i++) {
    for (const where of everybody()) say(socket, where, 'scan', SCAN);
    await sleep(timeout / 2);
  }
  questions.delete(question);
  return [...found.values()];
}

// -------------------------------------------------------------- one string
/** The same frame, but every `sharing` LEDs next to each other have the same colour: their average. What was lit in
 * one of them stays lit. */
function evened(frame, sharing) {
  if (sharing === 1) return frame;
  const even = new Uint8Array(frame.length), size = 3 * sharing;
  for (let first = 0; first < frame.length; first += size) {
    const group = frame.subarray(first, first + size);
    for (let c = 0; c < 3; c++) {
      const values = group.filter((_, i) => i % 3 === c), sum = values.reduce((a, b) => a + b, 0);
      const mean = sum && Math.max(1, Math.round(sum / values.length));
      for (let i = c; i < group.length; i += 3) even[first + i] = mean;
    }
  }
  return even;
}
/** The colour of the first of every `sharing` LEDs. */
const firstOfEach = (frame, sharing) =>
  (sharing === 1 ? frame : frame.filter((_, i) => Math.floor(i / 3) % sharing === 0));

const xor = bytes => bytes.reduce((a, b) => a ^ b, 0);

const NOTHING = Buffer.alloc(0);
/** The commands of a string, the byte that names each. */
const COMMAND = { frame: 0xb0, stream: 0xb1, status: 0xb2 };
/** A command as bytes: a sign, the length of what follows the name, the name, the rest, and a checksum. */
function packetOf(command, payload = NOTHING) {
  const { length } = payload, start = Buffer.from([0xbb, length >> 8, length & 255, command]);
  const bytes = Buffer.concat([start, payload]);
  return Buffer.concat([bytes, Buffer.from([xor(bytes)])]);
}
/** What a string says about DreamView: true for on, null if this is no such answer. */
function streamsBy(text) {
  const packet = Buffer.from(text || '', 'base64');
  const isAnswer = packet.length === 6 && packet.subarray(0, 4).equals(Buffer.from([0xbb, 0, 1, COMMAND.status]));
  return isAnswer && xor(packet) === 0 ? packet[4] === 1 : null;
}

function openString({ address, leds }, socket) {
  // "DreamView on" was said; if not, it goes before the next frame. It is said once and never repeated: a string that has
  // it on already falls out of it by that. If it gets lost the supervisor notices soon. See docs/drivers.md.
  let isAnnounced = true;
  let isOff = true;                  // switched off: it may be, until somebody knows
  const sharing = sharingOf(leds), colours = Math.ceil(leds / sharing);
  const lit = new Uint8Array(leds * 3);              // which colours of which LEDs are on
  const coloursOf = frame => firstOfEach(evened(frame, sharing), sharing);
  const send = packet => say(socket, address, 'razer', { pt: packet.toString('base64') });
  /** DreamView on or off: while on, the string shows only the frames sent. */
  const stream = on => send(packetOf(COMMAND.stream, Buffer.from([on ? 1 : 0])));
  const turn = value => say(socket, address, 'turn', { value });
  async function repeat(what) {
    for (let i = 0; i < REPEATED; i++) {
      what();
      await sleep(100);
    }
  }

  return {
    leds,
    sharing,
    fps: FPS,
    async start() {
      if (isOff) turn(1);
      isOff = false;
      isAnnounced = false;
    },
    paint(frame) {
      if (!isAnnounced) stream(true);
      isAnnounced = true;
      send(packetOf(COMMAND.frame, Buffer.concat([Buffer.from([0, colours]), coloursOf(frame)])));
    },
    async stop() {
      isAnnounced = true;
      await repeat(() => stream(false));
    },
    /** It keeps this colour, also over a power cut. Its brightness is left alone: that would dim our frames, too. In the
     * middle of a show it would be seen: a colour ends DreamView. */
    async setOwnColour([r, g, b]) {
      await repeat(() => say(socket, address, 'colorwc', { color: { r, g, b }, colorTemInKelvin: 0 }));
    },
    /** That ends DreamView, too. */
    async switchOff() {
      isAnnounced = true;
      isOff = true;
      await repeat(() => turn(0));
    },
    /** After a power cut or a Wi-Fi drop the string is out of DreamView and shows
     * its own colour. So it is asked whether DreamView is on, and whether it is switched on. */
    async health({ timeout = 1000 } = {}) {
      try {
        const status = await ask(address, 'status', {}, timeout), ready = streamsBy(status?.pt);
        if (ready === null) return { ok: false, detail: 'no answer' };
        // Not at once with the first: nobody knows whether it would answer both.
        const device = await ask(address, 'devStatus', {}, timeout);
        if (!device) return { ok: true, detail: '', ready };
        isOff = device.onOff === 0;
        return { ok: true, detail: '', ready, on: !isOff };
      } catch (e) {
        // Another server or program listens here: two senders would only fight over the string.
        if (e.code === 'EADDRINUSE') return { ok: false, detail: 'port taken', hold: true };
        return { ok: false, detail: e.message };
      }
    },
    close() {
      socket.close();
    },
    /** The lift makes even the faintest step a visible one, so a colour wavering
     * between 0 and 1 would blink: it comes on from 2 and goes out at 0. A dimmed
     * frame does not waver, and at 5% many lights are at 1: there they all come on. */
    correct(frame, dimmed = false) {
      // LEDs that share a colour are evened out before: half of a lifted colour could be dark again.
      return evened(frame, sharing).map((value, i) => {
        if (value === 0) lit[i] = 0;
        else if (value >= 2 || dimmed) lit[i] = 1;
        return lit[i] ? LIFTED[i % 3][value] : 0;
      });
    },
  };
}
/** What is wrong with an entry: `key` is the setting. */
const wrong = (key, message) => Object.assign(new Error(message), { key });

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
    de: [
      'Öffne die App Govee Home und tippe auf deine Lichterkette.',
      'Tippe oben rechts auf das Zahnrad.',
      'Schalte „LAN Control“ („LAN-Steuerung“) ein. Fehlt der Schalter, aktualisiere zuerst die Lichterkette in der App; manche Modelle haben ihn gar nicht.',
      'Warte eine halbe Minute und such dann noch einmal.',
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
    if (!net.isIP(config.address || '')) throw wrong('address', 'the address must be an IP address');
    if (!(config.leds >= 1)) throw wrong('leds', 'the number of LEDs must be 1 or more');
    const socket = dgram.createSocket('udp4');
    socket.on('error', () => {});    // no network just now: the supervisor notices
    await new Promise((resolve, reject) => {
      socket.once('error', reject);
      socket.bind(0, resolve);
    });
    return openString(config, socket);
  },
};
