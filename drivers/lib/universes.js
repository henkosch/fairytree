/* DMX universes, for the two protocols that carry them over the network: 512
 * channels each, three for an LED. So a string longer than 170 LEDs goes on in
 * the next universe, there from the first channel on. The last two channels of a
 * full one stay empty, or hold the beginning of the next LED: controllers differ.
 */
const CHANNELS = 512, WHOLE_LEDS = 510, COLOURS = 3;

export const CHANNEL = {
  key: 'channel',
  label: { en: 'First channel', de: 'Erster Kanal', hu: 'Első csatorna' },
  note: {
    en: 'Where in the first universe the string begins. Nearly always 1.',
    de: 'Wo die Lichterkette im ersten Universum beginnt. Fast immer 1.',
    hu: 'Hol kezdődik a füzér az első univerzumon belül. Szinte mindig 1.',
  },
  from: 1, to: CHANNELS - COLOURS + 1, preset: 1, rare: true,
};

export const SIZE = {
  key: 'size',
  label: { en: 'Channels in a universe', de: 'Kanäle je Universum', hu: 'Csatornák száma egy univerzumban' },
  note: {
    en: 'As on the controller’s own page. If the colours are wrong from the 171st LED on, try the other one.',
    de: 'Wie auf der Webseite des Controllers. Wenn die Farben ab der 171. LED nicht stimmen, versuch den anderen Wert.',
    hu: 'Ugyanannyi, mint a vezérlő weboldalán. Ha a 171. égőtől rosszak a színek, próbáld a másikat.',
  },
  choices: [WHOLE_LEDS, CHANNELS], preset: WHOLE_LEDS, rare: true,
};

/** Which part of a frame goes into which universe: [{ universe, skip, from, to }]. `skip`: the channels before it,
 * `from` and `to`: its bytes in the frame. */
export function partsOf({ universe, channel, size, leds }) {
  const parts = [], end = leds * COLOURS;
  let skip = channel - 1;
  for (let from = 0, n = universe; from < end; n++) {
    const free = CHANNELS - skip, fits = size === CHANNELS ? free : Math.floor(free / COLOURS) * COLOURS;
    const to = Math.min(end, from + fits);
    parts.push({ universe: n, skip, from, to });
    from = to;
    skip = 0;
  }
  return parts;
}
/** What of the network a string takes up. Two strings in one universe would wipe each other out: every packet says
 * the whole universe. */
export const occupied = ({ address, ...rest }) =>
  partsOf(rest).map(({ universe }) => `${address ?? 'everybody'} ${universe}`);
