/* The whole scan on made-up trees whose LEDs are known: films them the way a
 * hand holds a phone, reads the videos, works out the layout, and prints how
 * close it is to the truth. Takes some minutes, and needs ffmpeg.
 *
 *   node tools/check-scan.js [--keep FOLDER] [NAME ...]      the trees are in lib/made-up-scan.js
 *
 * --keep  keeps the videos in this folder, and uses those already there
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SCAN, codeFor, litIn } from '../web/effects/tools/scan.js';
import { Random, noise } from '../web/effects/lib/random.js';
import naturalTree from '../web/trees/natural.js';
import { look } from '../scan/adjust.js';
import { decode, FPS } from '../scan/decode.js';
import { ffmpeg } from '../scan/ffmpeg.js';
import { HEIGHT, TREES, WIDTH, compare, phonesAround, visible } from './lib/made-up-scan.js';
import { solve } from '../scan/solve.js';

/** The phone as a hand holds it at a time: it sways a little, and turns a little. */
function inHand(cam, seed, t) {
  const sway = (k, size) =>
    size * 2 * (noise(seed * 10 + k, 0.7 * t) - 0.5 + 0.3 * (noise(seed * 10 + k + 5, 4 * t) - 0.5));
  const turn = [sway(1, 0.012), sway(2, 0.012), sway(3, 0.012)];
  const { R } = cam;
  // Small turns: each row moves by the others.
  const row = k => R.slice(3 * k, 3 * k + 3);
  const add = (a, b, x, c, y) => a.map((v, i) => v + x * b[i] + y * c[i]);
  return {
    ...cam,
    C: cam.C.map((v, k) => v + sway(6 + k, 0.35)),
    R: [
      ...add(row(0), row(1), turn[2], row(2), -turn[1]),
      ...add(row(1), row(0), -turn[2], row(2), turn[0]),
      ...add(row(2), row(0), turn[1], row(1), -turn[0]),
    ],
  };
}

/** Films a layout for some seconds; resolves when the video is written. */
export async function film(layout, cam, file, { seed = 1, seconds = 20 } = {}) {
  const r = Random(seed * 31);
  const all = layout.strings.flatMap(s => s.points);
  const X = all.flat();
  const code = codeFor(all.length);
  const seen = visible(layout, cam, r);
  const begins = r.uniform(0, 6);
  // The room: dark furniture, and grain that is new in every frame.
  const room = new Float32Array(WIDTH * HEIGHT);
  const grain = new Float32Array(1 << 16).map(() => 7 * r.random());
  for (let y = 0, i = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++, i++) room[i] = 8 + 14 * noise(seed, x / 90) * noise(seed + 1, y / 70);
  const ff = spawn(ffmpeg(), [
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'gray',
    '-s',
    `${WIDTH}x${HEIGHT}`,
    '-r',
    `${FPS}`,
    '-i',
    'pipe:0',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    file,
  ]);
  const done = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', c => (c === 0 ? resolve() : reject(new Error('ffmpeg ' + c))));
  });
  for (let f = 0; f < seconds * FPS; f++) {
    const t = f / FPS;
    const slot = Math.floor((t + begins) / SCAN.slot_s) % code.slots;
    const now = inHand(cam, seed, t);
    const gain = 1 + 0.2 * Math.sin(0.7 * t + seed); // the phone adjusting to the light
    const img = new Uint8ClampedArray(WIDTH * HEIGHT);
    const light = room.slice();
    all.forEach((_, id) => {
      if (!seen[id] || !litIn(code, id, slot)) return;
      const [u, v] = look(now, X, 3 * id);
      const cu = u + WIDTH / 2;
      const cv = v + HEIGHT / 2;
      for (let y = Math.max(0, Math.round(cv) - 9); y <= Math.min(HEIGHT - 1, Math.round(cv) + 9); y++)
        for (let x = Math.max(0, Math.round(cu) - 9); x <= Math.min(WIDTH - 1, Math.round(cu) + 9); x++) {
          const d = (x - cu) ** 2 + (y - cv) ** 2;
          light[y * WIDTH + x] += gain * (170 * Math.exp(-d / 3.5) + 16 * Math.exp(-d / 60));
        }
    });
    const from = Math.floor(r.random() * 1e4);
    for (let i = 0; i < img.length; i++) img[i] = light[i] + grain[(i * 7 + from) & 0xffff];
    if (!ff.stdin.write(img)) await new Promise(next => ff.stdin.once('drain', next));
  }
  ff.stdin.end();
  return done;
}

if (process.argv[1] === import.meta.filename) {
  const {
    values: { keep },
    positionals: asked,
  } = parseArgs({ allowPositionals: true, options: { keep: { type: 'string' } } });
  const folder = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'tree-scan-'));
  fs.mkdirSync(folder, { recursive: true });
  console.log('tree                  LEDs read in each video        median   90%   seen twice  once  never   time');
  for (const [name, { tree, sides }] of Object.entries(TREES)) {
    if (asked.length && !asked.some(a => name.includes(a))) continue;
    const truth = naturalTree(tree);
    const leds = tree.leds.reduce((a, n) => a + n, 0);
    const views = [];
    const began = Date.now();
    for (const [k, cam] of phonesAround(truth, sides, { seed: tree.seed }).entries()) {
      const file = path.join(folder, `${name.replace(/\W+/g, '-')}-${k + 1}.mp4`);
      if (!fs.existsSync(file)) await film(truth, cam, file, { seed: tree.seed + k, seconds: leds > 500 ? 22 : 18 });
      views.push(await decode(file, leds));
    }
    const { layout, seen, other } = solve(views, { sizes: tree.leds });
    const { median, most } = compare(layout, truth);
    const count = of => String(seen.filter(of).length).padStart(5);
    console.log(
      name.padEnd(20),
      views
        .map(v => String(v.points.length).padStart(4))
        .join('')
        .padEnd(26),
      median.toFixed(2).padStart(9),
      most.toFixed(2).padStart(7),
      ' ',
      count(n => n > 1),
      '  ',
      count(n => n === 1),
      count(n => n === 0),
      `${((Date.now() - began) / 1000).toFixed(0)} s`.padStart(8),
      other ? ' or mirrored' : '',
    );
  }
  if (!keep) fs.rmSync(folder, { recursive: true, force: true });
}
