/* Trees to choose from for the picture on the screen, and those somebody makes
 * there: which layout, how high, and which kind of fir suits it. They have
 * nothing to do with the real tree.
 */
import livingRoom from './living_room.js';
import { SIZES, inRange } from './look.js';
import mattParker from './matt_parker_2021.js';
import naturalTree from './natural.js';

/** More would be too slow for the picture on a phone. */
export const MOST_LEDS = 1000;

/** By id. `layout`, or `settings` for naturalTree; `high`: metres from the lowest LED
 * to the highest (1.48 if not said), `base`: metres above the floor; `fir`: tree3d/kinds.js. */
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
export const RANGES = { strings: [1, 8, 1], leds: [20, 500, 10], turns: [1, 30, 0.5], ...SIZES, seed: [1, 9999, 1] };
export const STARTER = {
  strings: 2, leds: 200, turns: 8,
  width: 0.46, height: 1.5,
  from: 'bottom', clockwise: false, stacked: false, regular: false,
  seed: 1,
};

/** A tree of one's own with only what makes sense, whoever sent it. */
export function tidyOwn(given) {
  const own = { ...STARTER };
  for (const [key, range] of Object.entries(RANGES)) {
    if (Number.isFinite(given?.[key])) own[key] = inRange(given[key], range);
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
  return tidyOwn({
    ...settings,
    regular: settings.smooth,
    strings: settings.leds.length, leds: settings.leds[0],
    height: high ?? STARTER.height,
  });
}

/** What a choice puts on the screen: { layout, high, base, fir }, null for the tree the page has by itself. */
export function readyTree(id, own) {
  if (id === 'own') {
    const { strings, leds, height, regular, ...settings } = tidyOwn(own);
    const layout = naturalTree({ ...settings, smooth: regular, leds: Array(strings).fill(leds) });
    return { layout, high: height, base: 0, fir: 'nordmann' };
  }
  if (!Object.hasOwn(READY, id ?? '')) return null;
  const { layout, settings, high, base = 0, fir = 'nordmann' } = READY[id];
  return { layout: layout ?? naturalTree(settings), high, base, fir };
}

// ---------------------------------------------------------------- in a link
/** A few letters for an address: slim, or 2x200-8-46-150-1-tcs for one's own (percent and
 * centimetres; t: from the top, c: clockwise, s: stacked, r: regular). */
export function toWord(id, given) {
  if (id !== 'own') return id;
  const { strings, leds, turns, width, height, seed, from, clockwise, stacked, regular } = tidyOwn(given);
  const marks = [from === 'top' && 't', clockwise && 'c', stacked && 's', regular && 'r'].filter(Boolean).join('');
  const parts = [`${strings}x${leds}`, turns, Math.round(100 * width), Math.round(100 * height), seed];
  return [...parts, ...(marks ? [marks] : [])].join('-');
}
const WORD = new RegExp([
  /^(?<strings>\d{1,2})x(?<leds>\d{1,4})-(?<turns>\d{1,2}(?:\.5)?)/,
  /-(?<width>\d{1,3})-(?<height>\d{1,3})-(?<seed>\d{1,4})/,
  /(?:-(?<top>t?)(?<clockwise>c?)(?<stacked>s?)(?<regular>r?))?$/,
].map(part => part.source).join(''));
/** Reads it back: { tree, own }, or null if it means nothing. */
export function fromWord(word) {
  if (Object.hasOwn(READY, word ?? '')) return { tree: word };
  const said = WORD.exec(word ?? '')?.groups;
  if (!said) return null;
  const own = {
    strings: Number(said.strings), leds: Number(said.leds), turns: Number(said.turns),
    width: Number(said.width) / 100, height: Number(said.height) / 100,
    from: said.top ? 'top' : 'bottom', clockwise: !!said.clockwise, stacked: !!said.stacked, regular: !!said.regular,
    seed: Number(said.seed),
  };
  return { tree: 'own', own: tidyOwn(own) };
}
