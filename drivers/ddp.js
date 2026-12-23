/* Any controller that takes DDP: Falcon, ESPixelStick, the Falcon Player and
 * others. (WLED has a driver of its own, which finds it and asks how it is.)
 *
 * It is the simplest of the three ways to such controllers: one address, one
 * count, and no universes to add up. That is why it is worth a driver of its own.
 * They do not answer, so nobody can tell whether they are well.
 */
import { DDP_PORT, openDdp } from './lib/ddp.js';
import { inOrder } from './lib/colour-order.js';
import { REPEATED, openSocket, sent } from './lib/network.js';
import { ADDRESS, LEDS, ORDER, valuesOf } from './lib/settings.js';

const port = () => Number(process.env.DDP_PORT || DDP_PORT);       // another one for the tests

const FIRST = {
  key: 'first',
  label: { en: 'First LED', de: 'Erste LED', hu: 'Első égő' },
  note: {
    en: 'Only if the controller has several strings one after the other: the number of the LED this one begins with.',
    de: 'Nur wenn am Controller mehrere Lichterketten hintereinander hängen: die Nummer der LED, mit der diese beginnt.',
    hu: 'Csak akkor kell, ha a vezérlőn több füzér van egymás után: hányadik égőnél kezdődik ez a füzér.',
  },
  from: 1, to: 100000, preset: 1, rare: true,
};
const settings = [ADDRESS, LEDS, FIRST, ORDER];

function openString({ address, leds, first, order }, socket) {
  const packetsOf = openDdp({ firstLed: first - 1 }), ordered = inOrder(order);
  function paint(frame) {
    for (const packet of packetsOf(ordered(frame))) socket.send(packet, port(), address, () => {});
  }
  return {
    leds,
    fps: 30,
    async start() {},
    paint,
    /** Many of them would keep the last picture for ever. */
    async stop() {
      for (let i = 0; i < REPEATED; i++) paint(new Uint8Array(leds * 3));
      await sent();
    },
    async health() { return { ok: true, detail: '', unsure: true }; },
    close: () => socket.close(),
  };
}

export default {
  id: 'ddp',
  name: { en: 'DDP controller (Falcon, ESPixelStick, ...)', de: 'DDP-Controller (Falcon, ESPixelStick usw.)', hu: 'DDP-vezérlő (Falcon, ESPixelStick stb.)' },
  settings,
  silent: true,
  expert: true,
  help: {
    en: [
      'Open the controller’s own page and look for an input or mode called “DDP”. Switch it on.',
      'Set there how many LEDs hang on the output, and which kind they are.',
      'Enter the controller’s IP address and the number of LEDs here.',
    ],
    de: [
      'Öffne die Webseite des Controllers, such einen Eingang oder Modus namens „DDP“ und schalte ihn ein.',
      'Stell dort ein, wie viele LEDs am Ausgang hängen und welche Sorte es ist.',
      'Trag hier die IP-Adresse des Controllers und die Anzahl der LEDs ein.',
    ],
    hu: [
      'Nyisd meg a vezérlő saját weboldalát, keresd meg a „DDP” nevű bemenetet vagy üzemmódot, és kapcsold be.',
      'Ott állítsd be, hány égő van a kimeneten, és milyen fajta.',
      'Itt add meg a vezérlő IP-címét és az égők számát.',
    ],
  },
  // DDP has a way to ask, but hardly any controller answers.
  async discover() { return []; },
  async open(config) {
    return openString(valuesOf(settings, config), await openSocket());
  },
};
