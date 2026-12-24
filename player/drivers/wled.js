/* WLED, the free program that runs on many small controllers (ESP32, ESP8266).
 *
 * It is found by mDNS, tells about itself in JSON (https://kno.wled.ge/interfaces/json-api/),
 * and gets its pictures by DDP. From the first picture on it is "live": it shows
 * only what it is sent, also when it was switched off before. 2.5 s after the
 * last one (its "realtime timeout") it goes back to what it did, by itself.
 *
 * So nothing in it is changed for that, neither its brightness, nor whether it is
 * on, and it is as it was before also if this computer loses its power in the middle
 * of a show. What its owner has set there and keeps the tree dark is told instead
 * (`detail`). Only when somebody switches our lights off WLED is switched off, too:
 * otherwise its own effect would shine as soon as we are gone. For our next picture
 * it lights up again, and afterwards it is off.
 *
 * What it shows after a power cut is up to its own settings ("Turn LEDs on after power
 * up", a preset): beginStrip() in wled.cpp. A colour given to it now would not last,
 * so there is no setOwnColour() here. The names in this file are those of WLED's source:
 * udp.cpp (realtimeLock, exitRealtime), e131.cpp (handleDDPPacket), json.cpp, led.cpp.
 */
import { DDP_PORT, openDdp } from './lib/ddp.js';
import { askByHttp } from './lib/http.js';
import { MDNS_PORT, lookFor } from './lib/mdns.js';
import { onlyThese, openSocket, sent } from './lib/network.js';
import { ADDRESS, LEDS, valuesOf } from './lib/settings.js';

// They can be set from outside, for the tests. Looked up at every use, so a test that sets them late still
// never talks to real lights.
function port(which) {
  const [mdns, web, ddp] = (process.env.WLED_PORTS || `${MDNS_PORT},80,${DDP_PORT}`).split(',').map(Number);
  return { mdns, web, ddp }[which];
}
const SERVICE = '_wled._tcp.local';
const SEARCH_SHARE = 0.7;                // of the time for a search; the rest is for what was found last
const AT_A_TIME = 10;                    // of those that have answered a search

// WLED draws 42 pictures a second at most, and less on long strings; it leaves out what is too much.
const FPS = 30;
const LOWEST_BRIGHTNESS = 51;            // of 255, WLED's own. Below a fifth most effects are hardly seen

// ---------------------------------------------------------------- talking
/** What WLED answers under /json/`what`, or null if it does not in time, or something else than WLED does. With `state`
 * it is told something. */
async function askJson(address, what, timeout, state) {
  const how = state ? { method: 'POST', body: JSON.stringify(state) } : {};
  const headers = { 'Content-Type': 'application/json' };
  try {
    const { text } = await askByHttp({ address, port: port('web'), path: `/json/${what}`, headers, timeout, ...how });
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------- finding
const isWled = info => typeof info?.mac === 'string' && Number.isInteger(info.leds?.count);
function describe({ mac, name, leds }, address) {
  const isUnnamed = !name || name === 'WLED';
  return { id: mac, name: isUnnamed ? 'WLED' : `${name} (WLED)`, address, leds: leds.count };
}
/** The one at that address: a list of one, or of none. */
async function lookAt(address, timeout) {
  const info = await askJson(address, 'info', timeout);
  return isWled(info) ? [describe(info, address)] : [];
}
async function discover({ timeout = 2000, address } = {}) {
  if (address) return lookAt(address, timeout);
  const end = performance.now() + timeout, ask = where => lookAt(where, end - performance.now());
  // Where the address is known the question for the service may not get through, but this does.
  const known = [...new Set(onlyThese())], answers = known.map(ask);
  const queues = Array(AT_A_TIME).fill([]);          // promises, each of what it has found so far
  let next = 0;
  function found(where) {
    if (known.includes(where)) return;
    const i = next++ % AT_A_TIME, before = queues[i];
    queues[i] = (async () => [...await before, ...await ask(where)])();
  }
  await lookFor(SERVICE, { timeout: timeout * SEARCH_SHARE, port: port('mdns'), found });
  return (await Promise.all([...answers, ...queues])).flat();
}

// -------------------------------------------------------------- one string
/** Why the tree is dark or faint although WLED gets our pictures; '' if it is not. `wasOn`: it was on while it
 * showed them. If not, it was off before the first one, and lights up for them all the same. */
function troubleIn({ on, bri, lor }, wasOn) {
  if (lor) return 'taken over';          // "live override": its owner wants to see WLED's own effect
  if (!on && wasOn) return 'switched off';
  if (on && bri < LOWEST_BRIGHTNESS) return 'turned down';
  return '';
}

function openString({ address, leds }, socket) {
  const packetsOf = openDdp({ isCounted: true });
  let wasOn = false;
  return {
    leds,
    fps: FPS,
    // Nothing to get ready: the first picture does it.
    async start() {},
    paint(frame) {
      for (const packet of packetsOf(frame)) socket.send(packet, port('ddp'), address, () => {});
    },
    /** It would go back by itself, but not if its owner has set a timeout without an end. */
    async stop() {
      await sent();
      await askJson(address, 'state', 1000, { live: false });
    },
    /** Off without its usual fade (`tt`): otherwise its own effect would be seen fading out (stateUpdated). And its
     * neighbours that follow it (`udpn`) are not told: nobody has switched them off. */
    async switchOff() {
      await sent();
      await askJson(address, 'state', 1000, { on: false, tt: 0, live: false, udpn: { nn: true } });
    },
    async health({ timeout = 1000, wasOff = false } = {}) {
      const { state, info } = await askJson(address, 'si', timeout) ?? {};
      if (!isWled(info) || !state) return { ok: false, detail: 'no answer' };
      if (state.on || !info.live || wasOff) wasOn = !!state.on;
      return { ok: true, detail: info.live ? troubleIn(state, wasOn) : '', ready: !!info.live, on: !!(state.on || info.live) };
    },
    close: () => socket.close(),
  };
}

const settings = [ADDRESS, { key: 'id', label: { en: 'Device id', de: 'Geräte-ID', hu: 'Eszközazonosító' } }, LEDS];
export default {
  id: 'wled',
  name: 'WLED',
  settings,
  help: {
    en: [
      'Plug the controller in, and check in the WLED app or on its own page that the lights work.',
      'Connect it to the same Wi-Fi as this computer: in WLED under “Config”, “WiFi Setup”. While it only has a Wi-Fi of its own (WLED-AP), it cannot be found.',
      'Search again. If it does not show up, add it by its IP address, which WLED tells under “Info”.',
      'If the tree stays faint, turn the brightness up in WLED: this program does not change it.',
    ],
    de: [
      'Steck den Controller ein und sieh in der WLED-App oder auf seiner Webseite nach, ob die Lichterkette funktioniert.',
      'Verbinde ihn mit demselben WLAN wie diesen Computer: in WLED unter „Config“, „WiFi Setup“. Solange er nur sein eigenes WLAN hat (WLED-AP), ist er nicht zu finden.',
      'Such dann noch einmal. Erscheint er nicht, füge ihn mit seiner IP-Adresse hinzu; sie steht in WLED unter „Info“.',
      'Bleibt der Baum schwach, stell in WLED die Helligkeit höher: Dieses Programm ändert sie nicht.',
    ],
    hu: [
      'Dugd be a vezérlőt, és nézd meg a WLED alkalmazásban vagy a saját weboldalán, hogy működnek-e az égők.',
      'Csatlakoztasd ugyanahhoz a wifihez, amelyen ez a gép van: a WLED-ben a „Config”, majd a „WiFi Setup” menüben. Amíg csak a saját wifijét adja (WLED-AP), nem lehet megtalálni.',
      'Keress újra. Ha így sem jelenik meg, vedd fel az IP-címe alapján; ezt a WLED az „Info” alatt írja ki.',
      'Ha halvány marad a fa, a WLED-ben vedd feljebb a fényerőt: ez a program azt nem állítja át.',
    ],
  },
  discover,
  async open(config) {
    return openString(valuesOf(settings, config), await openSocket());
  },
};
