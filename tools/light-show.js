#!/usr/bin/env node
/* Checks a light show, makes its pictures, and draws them all into one PNG file: without lights, without a page and
 * without a running server. So whoever writes one, a person or an AI, sees at once whether every scene comes at its
 * moment. How one is written: docs/contracts/light-shows.md.
 *
 *   npm run light-show -- FOLDER            the folder with show.json and the song
 *
 *   --out FILE    where the picture goes (otherwise the system's folder for temporary files)
 *   --tree 1x100  another tree, as for npm run check; --data FOLDER, where the own effects are, too
 *
 * In the picture the time goes from left to right, a tenth of a second for each column, and the tree from the bottom to the
 * top. The line above it has a mark for each second, a longer one every ten, and a red one where a scene begins.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { drawLightShow } from '../player/drawing/light-show.js';
import { pngOf } from '../shared/node/png.js';
import { finishedPictures } from '../server/light-shows/finished.js';
import { readProject } from '../server/light-shows/project.js';
import { stripOf } from '../server/light-shows/strip.js';
import { Refused } from '../server/lib/http.js';
import { find } from '../server/shows/catalogue.js';
import { ownEffect, putUp } from './lib/drawings.js';
import { treeOf } from './lib/measure.js';

const FPS = 30;
const IN_COLUMN = 3;                     // pictures
const ROWS = 100, HEAD = 14, GREY = [120, 120, 120], RED = [255, 60, 60];
const { version } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'package.json'), 'utf8'));

const { values, positionals: [folder = ''] } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, tree: { type: 'string', default: 'living' }, data: { type: 'string' } },
});
function stop(why) {
  console.error(why);
  process.exit(2);
}
const file = path.join(folder, 'show.json');
if (!folder || !fs.existsSync(file)) stop('which light show? npm run light-show -- FOLDER, the one with its show.json');

async function draw(to, pictures, layout, scenes) {
  const columns = Math.ceil(pictures.count / IN_COLUMN), strip = await stripOf(pictures, layout, { columns, rows: ROWS });
  const begins = scenes.map(({ at }) => Math.floor((at * FPS) / IN_COLUMN));
  const inSecond = FPS / IN_COLUMN;
  function mark(x, y) {
    if (begins.includes(x)) return RED;
    const long = x % (10 * inSecond) ? 4 : 9;
    return x % inSecond === 0 && y >= HEAD - long ? GREY : [0, 0, 0];
  }
  fs.writeFileSync(to, pngOf(columns, HEAD + ROWS, (x, y) => {
    const at = 3 * ((y - HEAD) * columns + x);
    return y < HEAD ? mark(x, y) : strip.subarray(at, at + 3);
  }));
}

async function run() {
  const layout = treeOf(values.tree), text = fs.readFileSync(file, 'utf8'), id = path.basename(path.resolve(folder));
  // The own effects in it have to be read first; whatever else is wrong is said below.
  const own = [...new Set(text.match(/"own-[^"]+"/g) ?? [])].map(name => JSON.parse(name));
  await putUp(layout, own, values.data);
  const written = new Map();
  for (const name of own) written.set(name, await ownEffect(name));
  const project = readProject(text, {
    id,
    find: name => written.get(name)?.show ?? find(name),
    codeOf: name => written.get(name)?.code ?? null,
  });
  const pictures = await finishedPictures(project, { folder, treeId: 'tool', layout, version, draw: drawLightShow });
  const to = path.resolve(values.out || path.join(os.tmpdir(), `light-show-${id.replace(/\W+/g, '-')}.png`));
  await draw(to, pictures, layout, project.scenes);
  const flashes = pictures.flashes_at === null ? 'it does not flash' : `it flashes, first at second ${pictures.flashes_at}`;
  console.log(`${id}: ${project.seconds} s, ${project.scenes.length} scenes; ${flashes}`);
  console.log(to);
}
await run().catch(e => {
  if (!(e instanceof Refused)) throw e;
  const { place = '', what = e.message } = e.more ?? {};
  stop([place, what].filter(Boolean).join(': '));
});
