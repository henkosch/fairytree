/* A light show at a glance, as one picture: the time goes from left to right, the tree from the bottom to the top, and
 * each spot has the brightest colour that is seen at that height in that time.
 */
import { placesOf } from '../../effects/engine/draw.js';
import { pngOf } from '../../shared/node/png.js';

/** In spots: as many as a page has room for, more or less. */
const MOST_COLUMNS = 1000, ROWS = 64;
const TOGETHER = 200;                    // pictures looked at before anything else gets its turn
const pause = () => new Promise(resolve => setImmediate(resolve));

/** The row of each LED, the first one being the top of the tree. */
const rowsOf = (layout, rows) => placesOf(layout).flat().map(({ height }) =>
  Math.round((1 - Math.min(1, Math.max(0, height))) * (rows - 1)));

/** Of finished pictures (finished.js) on that layout. Returns r, g, b of each spot, row after row. */
export async function stripOf({ rgb, leds, count }, layout, { columns, rows }) {
  const all = leds.reduce((a, b) => a + b, 0), rowOf = rowsOf(layout, rows);
  const strip = new Uint8Array(columns * rows * 3);
  for (let number = 0; number < count; number++) {
    const column = Math.floor((number * columns) / count);
    for (let led = 0; led < all; led++) {
      const from = 3 * (number * all + led), to = 3 * (rowOf[led] * columns + column);
      for (let i = 0; i < 3; i++) strip[to + i] = Math.max(strip[to + i], rgb[from + i]);
    }
    if (number % TOGETHER === TOGETHER - 1) await pause();
  }
  return strip;
}
/** The same as a PNG for the page, with the key of the pictures in it. */
export async function stripPng(pictures, layout) {
  const columns = Math.min(MOST_COLUMNS, pictures.count), strip = await stripOf(pictures, layout, { columns, rows: ROWS });
  const colourAt = (x, y) => strip.subarray(3 * (y * columns + x), 3 * (y * columns + x + 1));
  return pngOf(columns, ROWS, colourAt, pictures.key);
}
