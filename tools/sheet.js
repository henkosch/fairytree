#!/usr/bin/env node
/* Draws effects into a PNG file, without lights, without a page and without
 * Chrome: so that somebody who only sees files, an AI for example, can look at
 * the work too. The tree is seen from the side the page looks at.
 *
 *   npm run sheet -- own-NAME [candles recipe.json ...]    two rows of twelve small pictures for each:
 *                                                          a tenth of a second apart, to see how things move,
 *                                                          and three seconds apart, to see what happens
 *   npm run sheet -- own-NAME --at 42                      one moment, large: from the front, and from behind
 *
 *   --from 60     the second at which the rows begin (20)
 *   --out FILE    where the picture goes (otherwise the system's folder for temporary files)
 *   --tree 1x100  another tree, as for npm run check; --data FOLDER, too
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { strings } from '../player/drawing/built-in-effects.js';
import { pictureOf } from '../effects/engine/flashing.js';
import { pngOf } from '../shared/node/png.js';
import { drawingOf, inWords, label, putUp } from './lib/drawings.js';
import { treeOf } from './lib/measure.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    from: { type: 'string', default: '20' },
    at: { type: 'string' },
    out: { type: 'string' },
    tree: { type: 'string', default: 'living' },
    data: { type: 'string' },
  },
});
function stop(why) {
  console.error(why);
  process.exit(2);
}
function treeNamed(name) {
  try {
    return treeOf(name);
  } catch (e) {
    return stop(e.message);
  }
}
if (!positionals.length) stop('which effects? npm run sheet -- own-NAME');
if (![values.from, values.at ?? 0].every(second => Number(second) >= 0)) stop('--from and --at are seconds');
const ids = await putUp(treeNamed(values.tree), positionals, values.data);

// ------------------------------------------------------------- the sheet
const isLarge = !!values.at;
const PICTURES_IN_ROW = 12;
const STEPS_S = [0.1, 3]; // between two pictures: in the first row of an effect, and in the second
const ZOOM = isLarge ? 5 : 1;
const GAP = 2;
const GAP_GREY = 48;
const WIDTH = 128 * ZOOM;
const HEIGHT = 196 * ZOOM;

/** Each picture of the sheet: { id, second, fromBehind, column, row }. */
const pictures = ids.flatMap((id, i) => (isLarge ? twoSides(id, i) : twoRows(id, 2 * i)));
function twoSides(id, row) {
  const second = Number(values.at);
  return [
    { id, second, fromBehind: false, column: 0, row },
    { id, second, fromBehind: true, column: 1, row },
  ];
}
function twoRows(id, firstRow) {
  return STEPS_S.flatMap((step_s, i) =>
    Array.from({ length: PICTURES_IN_ROW }, (_, column) => ({
      id,
      second: Number(values.from) + column * step_s,
      fromBehind: false,
      column,
      row: firstRow + i,
    })),
  );
}
const columns = 1 + Math.max(...pictures.map(picture => picture.column));
const rows = 1 + Math.max(...pictures.map(picture => picture.row));
const sheetWidth = columns * (WIDTH + GAP);
const sheetHeight = rows * (HEIGHT + GAP);
const sheet = new Float32Array(sheetWidth * sheetHeight * 3);

// -------------------------------------------------------------- the tree
// From the same side as the page's drawings (frontend/tree3d/drawn.js).
const toTheRight = ({ x, y }) => 0.676 * y - 0.737 * x;
const towardsUs = ({ x, y }) => 0.676 * x + 0.737 * y;
const leds = strings();
const reach = Math.max(1, ...leds.flat().map(place => Math.abs(toTheRight(place))));
const top = Math.max(1, ...leds.flat().map(place => place.z));
const scale = Math.min((WIDTH / 2 - 6 * ZOOM) / reach, (HEIGHT - 22 * ZOOM) / top);
const GLOW_REACH = 9 * ZOOM;

/** One LED in the picture that begins at `left`, `above`: a bright point and a faint glow around it. */
function paintLed(left, above, centreX, centreY, colour, strength) {
  for (let down = -GLOW_REACH; down <= GLOW_REACH; down++) {
    for (let right = -GLOW_REACH; right <= GLOW_REACH; right++) {
      const x = Math.round(centreX) + right;
      const y = Math.round(centreY) + down;
      if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
      const squared = ((x - centreX) ** 2 + (y - centreY) ** 2) / ZOOM ** 2;
      const light = strength * (1.1 * Math.exp(-squared / 3.2) + 0.13 * Math.exp(-squared / 22));
      const at = 3 * ((above + y) * sheetWidth + left + x);
      for (let channel = 0; channel < 3; channel++) sheet[at + channel] += colour[channel] * light;
    }
  }
}
/** The eye sees a dim LED much brighter than its number says. */
function asSeen(colour) {
  const brightest = Math.max(...colour);
  return colour.map(value => value * (brightest / 255) ** -0.4);
}
function paintTree({ fromBehind, column, row }, colours) {
  const side = fromBehind ? -1 : 1;
  leds.forEach((string, i) => {
    string.forEach((place, k) => {
      const colour = colours[i][k];
      if (!Math.max(...colour)) return;
      const x = WIDTH / 2 + side * toTheRight(place) * scale;
      const y = HEIGHT - 11 * ZOOM - place.z * scale;
      // Those at the back shine through the tree.
      const strength = side * towardsUs(place) < 0 ? 0.35 : 1;
      paintLed(column * (WIDTH + GAP), row * (HEIGHT + GAP), x, y, asSeen(colour), strength);
    });
  });
}

const drawings = new Map();
/** What an effect draws at a second: an [r, g, b] for every LED of every string. */
async function coloursAt(id, second) {
  if (!drawings.has(id)) drawings.set(id, await drawingOf(id));
  // Pictures are numbered: number 1 of so many a second is just this moment.
  const [number, fps] = second ? [1, 1 / second] : [0, 1];
  try {
    const { frames } = await drawings.get(id).frames(number, 1, { fps });
    const lengths = leds.map(string => string.length);
    return pictureOf(frames, lengths).map(string => string.map(colour => [...colour]));
  } catch (e) {
    return stop(inWords(e));
  }
}
for (const picture of pictures) paintTree(picture, await coloursAt(picture.id, picture.second));
for (const drawing of drawings.values()) drawing.close();

const usualName = `sheet-${label(ids[0]).replace(/\W+/g, '-')}.png`;
const file = path.resolve(values.out || path.join(os.tmpdir(), usualName));
fs.writeFileSync(file, pngOf(sheetWidth, sheetHeight, (x, y) => {
  if (x % (WIDTH + GAP) >= WIDTH || y % (HEIGHT + GAP) >= HEIGHT) return [GAP_GREY, GAP_GREY, GAP_GREY];
  const at = 3 * (y * sheetWidth + x);
  return [sheet[at], sheet[at + 1], sheet[at + 2]].map(value => Math.min(255, value));
}));
const names = ids.map(label).join(', ');
if (isLarge) console.log(`${file}: ${names} at second ${values.at}, from the front and from behind`);
else console.log(`${file}: from second ${values.from}, for each of ${names} a row 0.1 s apart and a row 3 s apart`);
