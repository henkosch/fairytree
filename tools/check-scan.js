#!/usr/bin/env node
/* The whole phone scan on made-up trees whose LEDs are known: films them, reads
 * the videos, works out the layout, and prints how close it is to the truth.
 * For whoever changes something in server/scan/. Takes some minutes, and needs ffmpeg.
 *
 *   node tools/check-scan.js [--keep FOLDER] [NAME ...]      the trees are in lib/made-up-scan.js
 *
 * --keep  keeps the videos in this folder, and uses those already there
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { decode } from '../server/scan/worker/decode.js';
import { solve } from '../server/scan/worker/solve.js';
import { groupsOf } from '../effects/measuring/scan.js';
import { forEachLed, togetherOf } from '../server/scan/shared-colours.js';
import naturalTree from '../shared/trees/natural.js';
import { film } from './lib/made-up-film.js';
import { TREES, compare, phonesAround } from './lib/made-up-scan.js';

const {
  values: { keep },
  positionals: asked,
} = parseArgs({ allowPositionals: true, options: { keep: { type: 'string' } } });

/** Films it from every side, if that was not done before, and reads the videos. */
async function viewsOf(truth, name, { tree, sides, sharing }, folder) {
  const together = togetherOf(tree.leds, sharing);
  const seconds = together.length > 500 ? 22 : 18;
  const views = [];
  for (const [i, camera] of phonesAround(truth, sides, { seed: tree.seed }).entries()) {
    const file = path.join(folder, `${name.replace(/\W+/g, '-')}-${i + 1}.mp4`);
    if (!fs.existsSync(file)) await film(truth, camera, file, { seed: tree.seed + i, seconds, sharing });
    views.push(await decode(file, together.length, () => {}, together));
  }
  return views;
}

const COLUMNS = [
  ['tree', 28],
  ['LEDs read in each video', 26],
  ['median', 8],
  ['90%', 8],
  ['seen twice', 12],
  ['once', 6],
  ['never', 7],
  ['time', 8],
];
const line = cells => cells.map((cell, i) => String(cell).padEnd(COLUMNS[i]?.[1] ?? 0)).join('');

const folder = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'tree-scan-'));
fs.mkdirSync(folder, { recursive: true });
console.log(line(COLUMNS.map(([title]) => title)));
for (const [name, { sharing = [], ...one }] of Object.entries(TREES)) {
  if (asked.length && !asked.some(word => name.includes(word))) continue;
  const began = Date.now();
  const { leds } = one.tree;
  const made = { ...one, sharing: leds.map((_, s) => sharing[s] ?? 1) };
  const truth = naturalTree(made.tree);
  const views = await viewsOf(truth, name, made, folder);
  const found = solve(views, { sizes: groupsOf(leds, made.sharing) });
  const { layout, seen, other } = forEachLed(found, leds, made.sharing);
  const { median, most } = compare(layout, truth);
  const count = isSo => seen.filter(isSo).length;
  const cells = [
    name,
    views.map(view => view.points.length).join(' '),
    median.toFixed(2),
    most.toFixed(2),
    count(times => times > 1),
    count(times => times === 1),
    count(times => times === 0),
    `${Math.round((Date.now() - began) / 1000)} s`,
  ];
  console.log(line([...cells, other ? 'or mirrored' : '']));
}
if (!keep) fs.rmSync(folder, { recursive: true, force: true });
