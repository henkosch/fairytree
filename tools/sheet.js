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
import { crc32, deflateSync } from 'node:zlib';
import { strings } from '../player/effects.js';
import { treeOf } from './lib/measure.js';
import { pictureOf } from '../web/shared/flashing.js';
import { drawingOf, inWords, label, putUp } from './lib/drawings.js';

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
const stop = why => {
  console.error(why);
  process.exit(2);
};
if (!positionals.length) stop('which effects? npm run sheet -- own-NAME');
if (![values.from, values.at ?? 0].every(v => Number(v) >= 0)) stop('--from and --at are seconds');
let layout;
try {
  layout = treeOf(values.tree);
} catch (e) {
  stop(e.message);
}
const ids = await putUp(layout, positionals, values.data);

const large = values.at !== undefined;
const GAP = 2;
const ZOOM = large ? 5 : 1;
const W = 128 * ZOOM;
const H = 196 * ZOOM;
/** Each picture of the sheet: { id, t, back, column, row }. */
const pictures = ids.flatMap((id, k) =>
  large
    ? [0, 1].map(column => ({ id, t: Number(values.at), back: column === 1, column, row: k }))
    : [0.1, 3].flatMap((step, part) =>
        Array.from({ length: 12 }, (_, column) => ({
          id,
          t: Number(values.from) + column * step,
          back: false,
          column,
          row: 2 * k + part,
        })),
      ),
);
const width = (1 + Math.max(...pictures.map(p => p.column))) * (W + GAP);
const height = (1 + Math.max(...pictures.map(p => p.row))) * (H + GAP);
const image = new Float32Array(width * height * 3);

// From the same side as the page's drawings (web/app/drawn.js).
const across = ({ x, y }) => 0.676 * y - 0.737 * x;
const near = ({ x, y }) => 0.676 * x + 0.737 * y;
const leds = strings();
const reach = Math.max(1, ...leds.flat().map(L => Math.abs(across(L))));
const top = Math.max(1, ...leds.flat().map(L => L.z));
const scale = Math.min((W / 2 - 6 * ZOOM) / reach, (H - 22 * ZOOM) / top);
const far = 9 * ZOOM;
/** One LED: a bright point and a faint glow around it. */
function dot(left, above, x, y, tint, strength) {
  for (let v = -far; v <= far; v++)
    for (let u = -far; u <= far; u++) {
      const X = Math.round(x) + u;
      const Y = Math.round(y) + v;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const d = ((X - x) ** 2 + (Y - y) ** 2) / ZOOM ** 2;
      const w = strength * (1.1 * Math.exp(-d / 3.2) + 0.13 * Math.exp(-d / 22));
      const at = 3 * ((above + Y) * width + left + X);
      for (let c = 0; c < 3; c++) image[at + c] += tint[c] * w;
    }
}
const drawings = new Map();
/** The picture of an effect at a second: an [r, g, b] for every LED of every string. */
async function pictureAt(id, second) {
  if (!drawings.has(id)) drawings.set(id, await drawingOf(id));
  try {
    // Pictures are numbered: number 1 of so many a second is just this moment.
    const { frames } = await drawings.get(id).frames(second && 1, 1, { fps: second ? 1 / second : 1 });
    return pictureOf(
      frames,
      leds.map(string => string.length),
    ).map(string => string.map(px => [...px]));
  } catch (e) {
    return stop(inWords(e));
  }
}
for (const { id, t, back, column, row } of pictures)
  (await pictureAt(id, t)).forEach((colours, k) =>
    colours.forEach((px, i) => {
      const most = Math.max(...px);
      const L = leds[k][i];
      const side = back ? -1 : 1;
      if (!most) return;
      // The eye sees a dim LED much brighter than its number says. Those at the back shine through the tree.
      dot(
        column * (W + GAP),
        row * (H + GAP),
        W / 2 + side * across(L) * scale,
        H - 11 * ZOOM - L.z * scale,
        px.map(v => v * (most / 255) ** -0.4),
        side * near(L) < 0 ? 0.35 : 1,
      );
    }),
  );
for (const drawing of drawings.values()) drawing.close();

// A PNG is rows of bytes, each after a 0, squeezed, in named and checked pieces.
const rows = Buffer.alloc((3 * width + 1) * height);
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    const line = x % (W + GAP) >= W || y % (H + GAP) >= H;
    for (let c = 0; c < 3; c++)
      rows[y * (3 * width + 1) + 1 + 3 * x + c] = line ? 48 : Math.min(255, image[3 * (y * width + x) + c]);
  }
function piece(name, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(name, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}
const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]); // 8 bits, red green blue
head.writeUInt32BE(width, 0);
head.writeUInt32BE(height, 4);
const file = path.resolve(values.out || path.join(os.tmpdir(), `sheet-${label(ids[0]).replace(/\W+/g, '-')}.png`));
fs.writeFileSync(
  file,
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    piece('IHDR', head),
    piece('IDAT', deflateSync(rows)),
    piece('IEND', Buffer.alloc(0)),
  ]),
);
console.log(
  large
    ? `${file}: ${ids.map(label).join(', ')} at second ${values.at}, from the front and from behind`
    : `${file}: from second ${values.from}, for each of ${ids.map(label).join(', ')} a row 0.1 s apart and a row 3 s apart`,
);
