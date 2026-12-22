/* Colours that go together, for "surprise me" and for the lab's palettes.
 * deep: for the dark background; main: neighbours that mix well; spark: the few
 * brightest points. Warm and cold by turns, as the seeds take them in this order.
 */
export const PALETTES = [
  { id: 'frost', deep: ['#00145a', '#003250'], main: ['#1e78ff', '#00b4dc', '#5a64ff'], spark: '#dcf0ff' },
  { id: 'embers', deep: ['#460a00', '#320000'], main: ['#ff4606', '#ff8214', '#c81000'], spark: '#ffd28c' },
  { id: 'pine', deep: ['#002d14', '#00263c'], main: ['#00a03c', '#008c82', '#28b45a'], spark: '#ffa03c' },
  { id: 'roses', deep: ['#3c0023', '#280037'], main: ['#ff1e50', '#ff5a1e', '#aa1482'], spark: '#ffdcb4' },
  { id: 'north', deep: ['#00143c', '#12003c'], main: ['#00be69', '#7d00be', '#0096be'], spark: '#d2ffe6' },
  { id: 'christmas', deep: ['#001446', '#0a0a37'], main: ['#dc000f', '#ff7814'], spark: '#ffe1a0' },
  { id: 'berries', deep: ['#12003c', '#23001e'], main: ['#6e28ff', '#ff1482', '#2846ff'], spark: '#ffd2f0' },
  { id: 'moonlight', deep: ['#000f46', '#050a37'], main: ['#325aff', '#8ca0ff', '#285ac8'], spark: '#ff8c28' },
];

/** What of a palette suits a block: the few brightest points for what glints, the
 * deep colours for what lies at the bottom, the main ones for the rest. */
export function coloursFor(palette, block, lowest = false) {
  if (block === 'sparkle') return [palette.spark];
  if (block === 'stars') return [palette.spark, palette.main[0]];
  return [...(lowest && (block === 'background' || block === 'shimmer') ? palette.deep : palette.main)];
}
/** The whole recipe in the colours of a palette. */
export const recolour = (recipe, palette) => ({ ...recipe, layers: recipe.layers.map((layer, k) => ({ ...layer, colors: coloursFor(palette, layer.block, k === 0) })) });
