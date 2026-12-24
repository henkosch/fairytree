/* A driver to start from. Copy this file to player/drivers/mylights.js, fill in what
 * your lights understand, and it is found at the next start.
 *
 * These made-up lights take their frames over UDP, and answer the word "hello".
 * Whatever yours need (HTTP, a serial port, a login) belongs in this file; the
 * rest of the program never learns of it.
 *
 * Every string is opened twice, in two processes: a player only calls start,
 * paint, stop, switchOff and setOwnColour; the supervisor calls discover and health, start when health
 * says the lights are not ready, and stop if the player cannot any more. Both
 * call close.
 *
 * Try it: add a line to tests/drivers.real.js, then node --test tests/drivers.real.js.
 */
import dgram from 'node:dgram';

const PORT = 5005;
const LEDS_IN_A_PACKET = 480;        // a network packet carries about 1450 bytes, so long strings need several

export default {
  id: 'template',                    // small letters; the same as the file's name
  name: 'My lights',
  // What the owner can set: everything open() takes. The page asks for it, and
  // keeps nothing that is not in this list. `address` and `id` are special: with an `id`, lights
  // whose address has changed are found again through discover(). More can be said of
  // a setting (its range, a note, a text for each language): docs/contracts/driver.md.
  settings: [
    { key: 'address', label: 'IP address', required: true },
    { key: 'leds', label: 'Number of LEDs', required: true },
    { key: 'port', label: `Port (${PORT} if empty)` },
  ],
  // Optional: what to do with these lights so that they are found, step by step.
  // The page shows it in the reader's language, or else in English.
  help: { en: ['Switch the lights on.', 'Allow control over the network in their app.'] },

  /** Looks for lights for `timeout` milliseconds; with an `address`, only there.
   * Resolves to [{ id, name, address, leds }]; leds is null if the lights do not
   * say. Lights that cannot be looked for: return []. */
  async discover(/* { timeout, address } */) {
    return [];
  },

  /** One string, from its entry in strings.json. Throw if the settings make no
   * sense. Do not throw because the lights are away: they may come back. */
  async open({ address, leds, port = PORT }) {
    if (!address || !(leds > 0)) throw new Error('the address and the number of LEDs are needed');
    const sock = dgram.createSocket('udp4');
    sock.on('error', () => {});
    // Frames get lost now and then. The next one is only 33 ms away.
    const send = bytes => sock.send(bytes, port, address, () => {});
    let waiting = null;
    sock.on('message', () => waiting?.());

    return {
      leds,
      fps: 30,                       // measure it: many lights drop what comes too fast

      /** Get ready to show frames, for example "switch on, live mode". May be called at any time. */
      async start() {},

      /** Show a frame: r, g, b for each LED. Send it and return, do not wait. */
      paint(frame) {
        for (let first = 0; first < leds; first += LEDS_IN_A_PACKET) {
          const colours = frame.subarray(first * 3, (first + LEDS_IN_A_PACKET) * 3);
          send(Buffer.concat([Buffer.from([first >> 8, first & 255]), colours]));
        }
      },

      /** Give the lights back to their own programs. */
      async stop() {},

      // Only if the lights can: switch them off, until start(); then health says `on`, too. And a colour that they
      // show whenever nothing comes from here, also after a power cut, so that nobody is dazzled at night: it is
      // told them once, before the first picture.
      // async switchOff() {},
      // async setOwnColour([r, g, b]) {},

      /** Do they answer? Never throws. Add `ready: false` if they answer but do
       * not show the frames, so start() is needed. */
      async health({ timeout = 1000 } = {}) {
        const ok = await new Promise(resolve => {
          const timer = setTimeout(resolve, timeout, false);
          waiting = () => {
            clearTimeout(timer);
            resolve(true);
          };
          send('hello');
        });
        return { ok, detail: ok ? '' : 'no answer' };
      },

      close() { sock.close(); },

      // Only if the LEDs need it: colour correction, as a new frame.
      // correct(frame, dimmed) { return frame.map(v => ...); },
    };
  },
};
