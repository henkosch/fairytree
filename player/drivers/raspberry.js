/* LEDs whose data wire is on a pin of the Raspberry Pi that runs this program,
 * without a controller in between.
 *
 * Node cannot reach the pins without a package, so a small program in Python does
 * it, with what Raspberry Pi OS brings along (lib/pi_leds.py). It gets every
 * picture through its input. When a player is killed that input closes, and the
 * helper switches the LEDs off.
 */
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { inOrder } from './lib/colour-order.js';
import { LEDS, ORDER, valuesOf } from './lib/settings.js';

const HELPER = path.join(import.meta.dirname, 'lib', 'pi_leds.py');
// Both can be set from outside, for the tests.
const python = () => process.env.PI_PYTHON || 'python3';
const model = () => process.env.PI_MODEL || '/proc/device-tree/model';

const CHECK_MS = 20000;                  // a small Raspberry Pi needs seconds to start Python
const AGAIN_MS = 5000;                   // before a helper that has ended is started again
const GOODBYE_MS = 1000;
// For one picture. A WS2812 takes 24 bits of 1.25 microseconds, and the helper needs time to make them. It must never
// fall behind: what waits for it in the pipe would be seen seconds late.
const MS_FOR_AN_LED = 0.04, MS_BESIDES = 3;

/** The kinds of LEDs, and the order in which nearly all of them want their colours. */
const USUAL_ORDER = { WS2812: 'GRB', APA102: 'BGR' };
/** So it depends on the kind of LEDs what is meant if nobody chooses: no order is the preset. */
const { preset, ...ORDER_OF_CHIP } = ORDER;
const settings = [
  LEDS,
  {
    key: 'chip',
    label: { en: 'Kind of LEDs', de: 'Art der LEDs', hu: 'Az égők fajtája' },
    note: {
      en: 'WS2812: one data wire; also sold as WS2811, SK6812 or NeoPixel. APA102: data and clock; also sold as SK9822 or DotStar.',
      de: 'WS2812: eine Datenleitung; auch als WS2811, SK6812 oder NeoPixel im Handel. APA102: Daten und Takt; auch als SK9822 oder DotStar im Handel.',
      hu: 'WS2812: egy adatvezeték; WS2811, SK6812 vagy NeoPixel néven is árulják. APA102: adat- és órajelvezeték; SK9822 vagy DotStar néven is árulják.',
    },
    choices: Object.keys(USUAL_ORDER), preset: 'WS2812',
  },
  ORDER_OF_CHIP,
];

// --------------------------------------------------------- can it work here?
/** Why not, by what the helper says. */
const MISSING = {
  'no python': {
    en: 'Python is missing. Install it with: sudo apt install python3 python3-spidev',
    de: 'Python fehlt. So installierst du es: sudo apt install python3 python3-spidev',
    hu: 'Hiányzik a Python. Így telepítheted: sudo apt install python3 python3-spidev',
  },
  'no spidev': {
    en: 'A part of Python is missing. Install it with: sudo apt install python3-spidev',
    de: 'Ein Teil von Python fehlt. So installierst du ihn: sudo apt install python3-spidev',
    hu: 'Hiányzik a Python egyik kiegészítője. Így telepítheted: sudo apt install python3-spidev',
  },
  'no spi': {
    en: 'SPI is switched off on this Raspberry Pi. Type sudo raspi-config, choose “Interface Options”, “SPI”, “Yes”, then restart it.',
    de: 'Auf diesem Raspberry Pi ist SPI ausgeschaltet. Gib sudo raspi-config ein, wähle „Interface Options“, „SPI“, „Yes“ und starte ihn dann neu.',
    hu: 'Ezen a Raspberry Pi-n ki van kapcsolva az SPI. Írd be: sudo raspi-config, válaszd az „Interface Options”, „SPI”, „Yes” lehetőséget, majd indítsd újra a gépet.',
  },
  'no rights': {
    en: 'The program may not use SPI. Type sudo usermod -aG spi YOUR-NAME, then restart the Raspberry Pi.',
    de: 'Das Programm darf SPI nicht verwenden. Gib sudo usermod -aG spi DEIN-BENUTZERNAME ein und starte den Raspberry Pi dann neu.',
    hu: 'A program nem használhatja az SPI-t. Írd be: sudo usermod -aG spi FELHASZNÁLÓNÉV, majd indítsd újra a Raspberry Pi-t.',
  },
};
/** What is missing, a key of MISSING; '' if nothing is. */
function whatIsMissing() {
  return new Promise(resolve => {
    execFile(python(), [HELPER, '--check'], { timeout: CHECK_MS, windowsHide: true }, (error, said) => {
      if (error) resolve('no python');
      else resolve(said.trim());
    });
  });
}
function isRaspberryPi() {
  try {
    return fs.readFileSync(model(), 'utf8').includes('Raspberry Pi');
  } catch (e) {
    return false;                        // another computer, or a container, which has no pins
  }
}
/** Whether to offer it in the setup: true, false, or why it cannot work yet. */
async function available() {
  if (!isRaspberryPi()) return false;
  const missing = await whatIsMissing();
  return missing ? MISSING[missing] ?? MISSING['no spi'] : true;
}

// -------------------------------------------------------------- one string
function openString({ leds, chip, order }) {
  const ordered = inOrder(order || USUAL_ORDER[chip]);
  let helper = null;
  let isWanted = false;                  // from start() to stop()
  let isWell = false;                    // it was seen that all is there

  /** Starts it, and again if it should end. What it complains about goes into the log. */
  function startHelper() {
    if (helper || !isWanted) return;
    const started = spawn(python(), [HELPER, leds, chip], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
    helper = started;
    const gone = () => {
      if (helper !== started) return;
      helper = null;
      setTimeout(startHelper, AGAIN_MS).unref();
    };
    started.on('exit', gone);
    started.on('error', gone);
    started.stdin?.on('error', () => {}); // it has just ended
  }
  function endHelper() {
    const ending = helper;
    isWanted = false;
    helper = null;
    ending?.stdin?.end();
    return ending;
  }
  return {
    leds,
    // A long string needs more time for one picture than there is.
    fps: Math.min(30, Math.floor(1000 / (leds * MS_FOR_AN_LED + MS_BESIDES))),
    async start() {
      isWanted = true;
      startHelper();
    },
    paint(frame) {
      // One is still on its way: this one would only come late.
      if (helper?.stdin?.writableLength === 0) helper.stdin.write(ordered(frame));
    },
    async stop() {
      const ending = endHelper();
      if (!ending || ending.exitCode !== null) return;
      await new Promise(resolve => {
        ending.once('exit', resolve);
        setTimeout(resolve, GOODBYE_MS);
      });
    },
    /** Only whether all is there: the LEDs themselves say nothing. */
    async health() {
      isWell ||= !(await whatIsMissing());
      return isWell ? { ok: true, detail: '', unsure: true } : { ok: false, detail: 'not possible here' };
    },
    close: endHelper,
  };
}

export default {
  id: 'raspberry',
  name: { en: 'LEDs wired to this Raspberry Pi', de: 'LEDs direkt an diesem Raspberry Pi', hu: 'Erre a Raspberry Pi-re kötött égősor' },
  settings,
  silent: true,
  expert: true,
  help: {
    en: [
      'The LEDs need a power supply of their own. Connect its minus with a GND pin of the Raspberry Pi, for example pin 6.',
      'Connect their data wire to pin 19 (GPIO 10). APA102 also has a clock wire: to pin 23 (GPIO 11).',
      'Many LEDs for 5 V need a level shifter in the data wire (such as 74AHCT125), because the Raspberry Pi gives 3.3 V.',
      'Only one string can be connected like this. More about it is in the installation guide.',
    ],
    de: [
      'Die LEDs brauchen ein eigenes Netzteil. Verbinde dessen Minuspol mit einem GND-Pin des Raspberry Pi, zum Beispiel Pin 6.',
      'Verbinde ihre Datenleitung mit Pin 19 (GPIO 10). APA102 hat auch eine Taktleitung: Sie kommt an Pin 23 (GPIO 11).',
      'Viele LEDs für 5 V brauchen in der Datenleitung einen Pegelwandler (zum Beispiel 74AHCT125), weil der Raspberry Pi nur 3,3 V liefert.',
      'So lässt sich nur eine Lichterkette anschließen. Mehr dazu steht in der Installationsanleitung.',
    ],
    hu: [
      'Az égőknek saját tápegység kell. Ennek a mínusz pólusát kösd össze a Raspberry Pi egyik GND lábával, például a 6-ossal.',
      'Az adatvezetéket a 19-es lábra kösd (GPIO 10). Az APA102-nek órajelvezetéke is van: az a 23-as lábra kerül (GPIO 11).',
      'Az 5 V-os égők többségéhez szintillesztő kell az adatvezetékbe (például 74AHCT125), mert a Raspberry Pi csak 3,3 V-ot ad.',
      'Így csak egy füzér köthető be. Bővebben a telepítési útmutató ír róla.',
    ],
  },
  available,
  occupies: () => ['/dev/spidev0.0'],
  async discover() { return []; },
  async open(config) {
    return openString(valuesOf(settings, config));
  },
};
