/* Films the tree of the page picture by picture, however slow the computer is, for pictures that move. */
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './chrome.js';
import { TREE_IS_READY, playAt } from './in-page.js';

/** The size of the tree's picture in the page, whose window is a little larger. */
export const FILMED = { width: 540, height: 720 };

/** The tree in the pictures that are to be beautiful: slim and dense, and wound by hand with enough lights to show a
 * shape (shared/tree-choice.js). */
const STRINGS = { leds: [250, 250, 250, 250], turns: 16, width: 0.5, seed: 6, from: 'bottom', stacked: true };
export const FINE_TREE = { tree: 'own', own: STRINGS, fir: 'slim', baubles: true, table: null };

/** Films `count` pictures of an effect from that second on, `fps` a second, into a folder of its own, `pace` times as
 * fast as it is. `prepare` is a script for the page before that. Returns what ffmpeg needs to read them. */
export async function filmTree(open, { id, from, pace = 1 }, { count, fps, prepare = TREE_IS_READY, work }) {
  const folder = path.join(work, id);
  fs.mkdirSync(folder);
  const page = await open('?record', { width: 600, height: 800 });
  await page.wait('!!window.recordClip');
  await page.run(prepare);
  await sleep(2500);
  for (let number = 0; number < count; number++) {
    await page.run(playAt(id, from + (pace * number) / fps));
    await page.shot(path.join(folder, `${String(number).padStart(3, '0')}.png`));
  }
  await page.close();
  return ['-framerate', String(fps), '-i', path.join(folder, '%03d.png')];
}

/** One picture of the page after `prepare`: a file. */
export async function takeStill(open, { prepare, file }) {
  const page = await open('?record', { width: 600, height: 800 });
  await page.wait('!!window.recordClip');
  await page.run(prepare);
  await sleep(2500);
  await page.shot(file);
  await page.close();
  return file;
}

/** The same bytes as pictures of that size. */
export function picturesIn(bytes, { width, height }) {
  const length = 3 * width * height;
  return Array.from({ length: bytes.length / length }, (_, i) => bytes.subarray(i * length, (i + 1) * length));
}

/** The end is blended into the beginning, over so many pictures, so it goes round without a jump. */
export function goRound(pictures, blend) {
  const rest = pictures.slice(blend);
  const alone = rest.length - blend;
  return rest.map((picture, i) => {
    if (i < alone) return picture;
    const start = pictures[i - alone];
    const share = (i - alone + 1) / (blend + 1);
    return picture.map((value, at) => Math.round(value + share * (start[at] - value)));
  });
}
