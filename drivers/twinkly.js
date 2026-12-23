/* Twinkly lights over the home network. Nobody has tried this with real ones yet.
 *
 * Their maker does not say how to talk to them. What is known was found out by
 * others: https://xled-docs.readthedocs.io (called "the documentation" below) and
 * the program xled that goes with it, https://github.com/scrool/xled.
 *
 * Questions and commands go over HTTP, the pictures over UDP to port 7777. Nearly
 * everything needs a login, and the lights know only the newest one. So only
 * health() logs in, which nobody but the supervisor calls; the players get that
 * login through adopt().
 */
import { randomBytes } from 'node:crypto';
import dgram from 'node:dgram';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

// Both can be set from outside, for the tests and for networks where a broadcast
// does not get through (then a list of addresses to ask). Looked up at every use,
// so a test that sets them late still never talks to real lights.
function port(which) {
  const [web, search, pictures] = (process.env.TWINKLY_PORTS || '80,5555,7777').split(',').map(Number);
  return { web, search, pictures }[which];
}
const everybody = () => {
  const these = process.env.TWINKLY_EVERYBODY || process.env.TREE_EVERYBODY;
  return these ? these.split(',') : ['255.255.255.255', ...networks()];
};
/** The address that reaches everybody, for each network this computer is in: 255.255.255.255 goes to one of them only. */
function networks() {
  const mine = Object.values(os.networkInterfaces()).flat().filter(one => one?.family === 'IPv4' && !one.internal);
  return mine.map(({ address, netmask }) => {
    const mask = netmask.split('.');
    return address.split('.').map((part, i) => Number(part) | (255 & ~mask[i])).join('.');
  });
}

const FPS = 30;                          // more is never drawn
/** For lights that do not say how many frames a second they can show, or say 1: firmware 2.4.6 does, by mistake. */
const USUAL_FPS = 25;
/** What a login is good for, if the lights do not say, and the part of that after which there is a new one. */
const LOGIN_LASTS_S = 14400, RENEWED_AT = 0.95;
const COMMAND_MS = 1000;                 // so long a command waits for its answer: there are 2 s for a goodbye
const OK = 1000;                         // the `code` in an answer that means yes

// ---------------------------------------------------------------- talking
/** An error in words that its reader can do something with. */
const problem = (message, more) => Object.assign(new Error(message), { isClear: true, ...more });

/** The answer to an HTTP request, { status, text }. Not with fetch(): on Windows a program that ends soon after it
 * may crash, and giving the lights back is the last thing a player does. */
function request(address, what, { method, headers, body, timeout }) {
  return new Promise((resolve, reject) => {
    const options = {
      host: address, port: port('web'), path: `/xled/v1/${what}`, method, headers,
      agent: false,                      // no connection is kept: so small a computer has few of them to give away
      signal: AbortSignal.timeout(Math.ceil(timeout)),
    };
    const asked = http.request(options, answer => {
      let text = '';
      answer.setEncoding('utf8');
      answer.on('data', piece => {
        text += piece;
      });
      answer.on('end', () => resolve({ status: answer.statusCode, text }));
      answer.on('error', reject);
    });
    asked.on('error', reject);
    asked.end(body);
  });
}
/** What the lights say to that, or an error: with a `status` if they said no. `send` makes a command of the question. */
async function ask(address, what, { token, send, timeout = COMMAND_MS } = {}) {
  const body = send && JSON.stringify(send);
  const headers = {
    ...(send && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }),
    ...(token && { 'X-Auth-Token': token }),
  };
  const { status, text } = await request(address, what, { method: send ? 'POST' : 'GET', headers, body, timeout });
  if (status !== 200) throw problem(`${what} refused: ${status}`, { status });
  const said = JSON.parse(text), { code = OK } = said;
  if (code !== OK) throw problem(`${what} refused: ${code}`, { status });
  return said;
}

// ---------------------------------------------------------------- finding
const isLit = ({ number_of_led: leds }) => leds > 0;
/** What lights at this address say about themselves, null if there are none. */
async function describe(address, timeout) {
  try {
    const about = await ask(address, 'gestalt', { timeout });
    if (!about.mac || !isLit(about)) return null;
    const { device_name: called = '' } = about;
    const name = /twinkly/i.test(called) ? called : `Twinkly ${called || about.product_code}`;
    return { id: about.mac, name, address, leds: about.number_of_led };
  } catch (e) {
    return null;                         // nobody there, or something else
  }
}

const SEARCH = Buffer.from('\x01discover');
/** Twinkly lights answer with their address, "OK" and their name. */
const isAnswer = message => message.subarray(4, 6).toString() === 'OK';

async function discover({ timeout = 2000, address } = {}) {
  if (address) return [await describe(address, timeout)].filter(Boolean);
  const end = performance.now() + timeout, found = new Map();
  const socket = dgram.createSocket('udp4');
  socket.on('error', () => {});
  socket.on('message', (message, from) => {
    if (!isAnswer(message) || found.has(from.address)) return;
    found.set(from.address, describe(from.address, Math.max(0, end - performance.now())));
  });
  await new Promise(resolve => socket.bind(0, resolve));
  socket.setBroadcast(true);
  // Twice, because Wi-Fi may lose one.
  for (let i = 0; i < 2; i++) {
    for (const where of everybody()) socket.send(SEARCH, port('search'), where, () => {});
    await sleep(timeout / 2);
  }
  socket.close();
  return (await Promise.all(found.values())).filter(Boolean);
}

// ------------------------------------------------------------- the pictures
/** The colours of an LED as its bytes, for each kind of LED (`led_profile`). */
const KINDS = {
  RGB: (r, g, b) => [r, g, b],
  /** What the three have in common is white, and there is an LED for that. It comes first. */
  RGBW(r, g, b) {
    const white = Math.min(r, g, b);
    return [white, r - white, g - white, b - white];
  },
  /** Amber and two whites, no colours. Nobody has written down which byte is which, so all shine alike. */
  AWW(r, g, b) {
    const level = Math.max(r, g, b);
    return [level, level, level];
  },
};

const LARGEST_PART = 900;
/** A picture as messages, in the three ways there have been. `key` is the login as bytes. */
const PACKETS = {
  1: (key, leds, bytes) => [Buffer.concat([Buffer.of(1), key, Buffer.of(leds), bytes])],
  2: (key, leds, bytes) => [Buffer.concat([Buffer.of(2), key, Buffer.of(0), bytes])],
  3(key, leds, bytes) {
    const parts = [];
    for (let at = 0; at < bytes.length; at += LARGEST_PART) {
      parts.push(Buffer.concat([Buffer.of(3), key, Buffer.of(0, 0, parts.length), bytes.subarray(at, at + LARGEST_PART)]));
    }
    return parts;
  },
};
const MOST_LEDS_BEFORE = 255;            // their number is one byte in the first way

/** Firmware of the first generation; most of it does not even say so. The documentation knows only D, the
 * others are from the source of LedFx (ledfx/devices/twinkly_client.py). */
const FIRST_GENERATION = 'ABCDEHJK';
/** Which of the ways lights understand: the first generation the first one, the second generation the third one
 * since its firmware 2.4.14. */
function packetsFor({ fw_family: family = 'D' }, firmware) {
  if (FIRST_GENERATION.includes(family)) return 1;
  const [major, minor, patch] = firmware.split('.').map(number => parseInt(number, 10));
  const isOld = major < 2 || (major === 2 && (minor < 4 || (minor === 4 && patch < 14)));
  return isOld ? 2 : 3;
}
const fpsOf = ({ frame_rate: fps }) => (fps >= 2 ? Math.min(FPS, Math.floor(fps)) : USUAL_FPS);

// ---------------------------------------------------------------- the login
/** What lights did before we played on them, by their address: { mode, effect_id }. */
const modesBefore = new Map();
/** In this mode they show our pictures. */
const LIVE = 'rt';
/** Without pictures they go back to this one by themselves, whatever they did before. */
const LEFT_ALONE = 'movie';

/** What they are to do again when we are done. If it looks like our own doing, it is what they did before that. */
async function modeBefore(address, token, timeout) {
  const { mode } = await ask(address, 'led/mode', { token, timeout });
  if ([LIVE, LEFT_ALONE].includes(mode)) return modesBefore.get(address) ?? { mode: LEFT_ALONE };
  if (mode !== 'effect') return { mode };
  const { effect_id } = await ask(address, 'led/effects/current', { token, timeout });
  return { mode, effect_id };
}
/** A new login, with all a player has to know about the lights: { token, before, packets, kind, fps }. */
async function logIn({ address, leds }, timeout) {
  const about = await ask(address, 'gestalt', { timeout }), kind = about.led_profile ?? 'RGB';
  if (!KINDS[kind]) throw problem(`unknown kind of LEDs: ${kind}`);
  const challenge = randomBytes(32).toString('base64');
  const login = await ask(address, 'login', { send: { challenge }, timeout });
  const { authentication_token: token, authentication_token_expires_in: lasts_s = LOGIN_LASTS_S } = login;
  await ask(address, 'verify', { token, send: { 'challenge-response': login['challenge-response'] }, timeout });
  const { version } = await ask(address, 'fw/version', { token, timeout }), packets = packetsFor(about, version);
  if (packets === 1 && leds > MOST_LEDS_BEFORE) throw problem(`these lights take ${MOST_LEDS_BEFORE} LEDs at most`);
  const before = await modeBefore(address, token, timeout);
  modesBefore.set(address, before);
  return {
    session: { token, before, packets, kind, fps: fpsOf(about) },
    renewAt: performance.now() + 1000 * RENEWED_AT * lasts_s,
  };
}

// -------------------------------------------------------------- one string
function openString({ address, leds }, socket) {
  let session = null;                    // see logIn()
  let renewAt = 0;                       // when that is too old, on the clock of performance.now()
  let isLive = false;                    // whether they are to show our pictures

  /** Nobody waits for more than the attempt: health() notices whether it worked. */
  const setMode = mode => ask(address, 'led/mode', { token: session.token, send: mode }).catch(() => {});
  /** The mode they are in. Null if they do not know our login, because it is too old or somebody else logged in. */
  async function modeNow(timeout) {
    if (!session || performance.now() > renewAt) return null;
    try {
      return (await ask(address, 'led/mode', { token: session.token, timeout })).mode;
    } catch (e) {
      if (e.status === 401) return null;
      throw e;
    }
  }

  return {
    leds,
    /** They say it with the login. */
    get fps() { return session?.fps ?? USUAL_FPS; },
    async start() {
      isLive = true;
      if (session) await setMode({ mode: LIVE });
    },
    paint(frame) {
      if (!session) return;
      const { token, packets, kind } = session, bytes = [];
      for (let i = 0; i < frame.length; i += 3) bytes.push(...KINDS[kind](frame[i], frame[i + 1], frame[i + 2]));
      for (const packet of PACKETS[packets](Buffer.from(token, 'base64'), leds, Buffer.from(bytes))) {
        socket.send(packet, port('pictures'), address, () => {});
      }
    },
    async stop() {
      isLive = false;
      if (session) await setMode(session.before);
    },
    async health({ timeout = 1000 } = {}) {
      try {
        let mode = await modeNow(timeout);
        if (mode === null) {
          ({ session, renewAt } = await logIn({ address, leds }, timeout));
          mode = await modeNow(timeout);
        }
        return { ok: true, detail: '', ready: mode === LIVE, session };
      } catch (e) {
        return { ok: false, detail: e.isClear ? e.message : 'no answer' };
      }
    },
    adopt(next) {
      session = next;
      // start() may have come before it. And after a login nobody knows for sure in which mode they are.
      if (isLive) setMode({ mode: LIVE });
    },
    /** The map somebody made in the app of the lights. There x goes to the right, y up, and z towards whoever
     * looks; that last one is a guess. */
    async points() {
      if (!session) return null;
      const { source, synthesized, coordinates } = await ask(address, 'led/layout/full', { token: session.token })
        .catch(e => {
          if (e.status === 404) return {};           // too old to know what a map is
          throw e;
        });
      const isMeasured = ['2d', '3d'].includes(source) && !synthesized && coordinates?.length > 0;
      return isMeasured ? coordinates.map(({ x, y, z }) => [x, source === '3d' ? -z : 0, y]) : null;
    },
    close: () => socket.close(),
  };
}
/** What is wrong with an entry: `key` is the setting. */
const wrong = (key, message) => Object.assign(new Error(message), { key });

export default {
  id: 'twinkly',
  name: 'Twinkly',
  settings: [
    { key: 'address', label: 'IP address', required: true },
    { key: 'id', label: 'Device id' },
    { key: 'leds', label: 'Number of LEDs', required: true },
  ],
  help: {
    en: [
      'Set the lights up in the Twinkly app, in your home Wi-Fi. Lights that make a Wi-Fi of their own are not found.',
      'Set their brightness to 100% there: this program can only make them darker than that.',
      'Close the Twinkly app on every phone. These lights listen to one program at a time.',
      'Wait half a minute, then search again.',
    ],
    de: [
      'Richte die Lichterkette in der Twinkly-App ein, in deinem WLAN zu Hause. Eine Lichterkette, die ihr eigenes WLAN aufspannt, wird nicht gefunden.',
      'Stell dort ihre Helligkeit auf 100 %: Dieses Programm kann sie nur dunkler machen, nicht heller.',
      'Schließ die Twinkly-App auf allen Telefonen. Diese Lichterketten hören immer nur auf ein Programm.',
      'Warte eine halbe Minute und such dann noch einmal.',
    ],
    hu: [
      'Állítsd be a füzért a Twinkly alkalmazásban, az otthoni wifidre csatlakoztatva. Ha a füzér a saját wifijét használja, a program nem találja meg.',
      'Ugyanott állítsd a fényerejét 100%-ra, mert ez a program ennél csak sötétebbre tudja venni.',
      'Zárd be a Twinkly alkalmazást minden telefonon. Ezek a füzérek egyszerre csak egy programra figyelnek.',
      'Várj fél percet, aztán keress újra.',
    ],
  },
  discover,
  async open(config) {
    if (!net.isIP(config.address || '')) throw wrong('address', 'the address must be an IP address');
    if (!(config.leds >= 1)) throw wrong('leds', 'the number of LEDs is needed');
    const socket = dgram.createSocket('udp4');
    socket.on('error', () => {});        // no network just now: the supervisor notices
    return openString(config, socket);
  },
};
