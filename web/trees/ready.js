/* Trees to choose from for the picture on the screen, and those somebody makes
 * there: which layout, how high, and which kind of fir suits it. They have
 * nothing to do with the real tree.
 */
import livingRoom from './living_room.js';
import mattParker from './matt_parker_2021.js';
import naturalTree from './natural.js';

/** More would be too slow for the picture on a phone. */
export const MOST_LEDS = 1000;

/** By id. `layout`, or `settings` for naturalTree; `high`: metres from the lowest LED
 * to the highest (1.48 if not said), `base`: metres above the floor; `fir`: tree3d/fir.js. */
export const READY = {
  living: { layout: livingRoom },
  parker: { layout: mattParker },
  slim: { settings: { leds: [200], turns: 13, width: 0.3, seed: 4 }, high: 1.6, fir: 'slim' },
  wide: { settings: { leds: [150, 150], turns: 6, width: 0.82, seed: 2 }, high: 1.3, fir: 'spruce' },
  small: { settings: { leds: [50], turns: 6, width: 0.8, seed: 3 }, high: 0.68, base: 0.5 },
  big: { settings: { leds: [250, 250, 250, 250], turns: 9, width: 0.62, seed: 5 }, high: 1.66 },
  stacked: { settings: { leds: [100, 100, 100, 100], turns: 16, stacked: true, width: 0.5, seed: 6 } },
  top: { settings: { leds: [300], turns: 9, from: 'top', width: 0.52, seed: 7 }, fir: 'spruce' },
  loose: { settings: { leds: [100], turns: 4, width: 0.5, seed: 8 } },
  dense: { settings: { leds: [500], turns: 26, width: 0.44, seed: 9 }, fir: 'slim' },
  spiral: { settings: { leds: [300], turns: 12, width: 0.5, smooth: true }, fir: 'none' },
};

/** The numbers somebody can set for a tree of their own: [least, most, step]. */
export const RANGES = { strings: [1, 8, 1], leds: [20, 500, 10], turns: [1, 30, 0.5], width: [0.2, 1, 0.02], height: [0.5, 1.7, 0.05], seed: [1, 9999, 1] };
export const STARTER = { strings: 2, leds: 200, turns: 8, width: 0.46, height: 1.5, from: 'bottom', clockwise: false, stacked: false, regular: false, seed: 1 };

/** A tree of one's own with only what makes sense, whoever sent it. */
export function tidyOwn(given) {
  const own = { ...STARTER };
  for (const [key, [min, max, step]] of Object.entries(RANGES)) {
    const v = given?.[key];
    if (Number.isFinite(v)) own[key] = +Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(2);
  }
  own.leds = Math.min(own.leds, mostLeds(own.strings));
  own.from = given?.from === 'top' ? 'top' : 'bottom';
  for (const key of ['clockwise', 'stacked', 'regular']) own[key] = given?.[key] === true;
  return own;
}
/** How many LEDs each of so many strings may have. */
export const mostLeds = strings => Math.min(RANGES.leds[1], 10 * Math.floor(MOST_LEDS / strings / 10));

/** The settings to begin with when somebody goes on from one of those above. */
export function asOwn(id) {
  const { settings, high, layout } = READY[id] ?? {};
  if (!settings) return tidyOwn(layout && { strings: layout.strings.length, leds: layout.strings[0].points.length });
  return tidyOwn({ ...settings, regular: settings.smooth, strings: settings.leds.length, leds: settings.leds[0], height: high ?? STARTER.height });
}

/** What a choice puts on the screen: { layout, high, base, fir }, null for the tree the page has by itself. */
export function readyTree(id, own) {
  if (id === 'own') {
    const { strings, leds, height, regular, ...settings } = tidyOwn(own);
    return { layout: naturalTree({ ...settings, smooth: regular, leds: Array(strings).fill(leds) }), high: height, base: 0, fir: 'nordmann' };
  }
  if (!Object.hasOwn(READY, id ?? '')) return null;
  const { layout, settings, high, base = 0, fir = 'nordmann' } = READY[id];
  return { layout: layout ?? naturalTree(settings), high, base, fir };
}

// ---------------------------------------------------------------- in a link
const KEYS = ['strings', 'leds', 'turns', 'width', 'height', 'seed'];
/** A few letters for an address: slim, or 2x200-8-46-150-1-tcs for one's own (percent and
 * centimetres; t: from the top, c: clockwise, s: stacked, r: regular). */
export function toWord(id, given) {
  if (id !== 'own') return id;
  const own = tidyOwn(given), marks = (own.from === 'top' ? 't' : '') + (own.clockwise ? 'c' : '') + (own.stacked ? 's' : '') + (own.regular ? 'r' : '');
  return `${own.strings}x${own.leds}-${[own.turns, Math.round(100 * own.width), Math.round(100 * own.height), own.seed].join('-')}${marks && '-' + marks}`;
}
/** Reads it back: { tree, own }, or null if it means nothing. */
export function fromWord(word) {
  if (Object.hasOwn(READY, word ?? '')) return { tree: word };
  const found = /^(\d{1,2})x(\d{1,4})-(\d{1,2}(?:\.5)?)-(\d{1,3})-(\d{1,3})-(\d{1,4})(?:-(t?)(c?)(s?)(r?))?$/.exec(word ?? '');
  if (!found) return null;
  const [, ...said] = found, own = Object.fromEntries(KEYS.map((key, i) => [key, Number(said[i]) / (key === 'width' || key === 'height' ? 100 : 1)]));
  return { tree: 'own', own: tidyOwn({ ...own, from: said[6] ? 'top' : 'bottom', clockwise: !!said[7], stacked: !!said[8], regular: !!said[9] }) };
}
