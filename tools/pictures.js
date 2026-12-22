#!/usr/bin/env node
/* Takes the pictures of the README again, from the page as it is now:
 *
 *   npm run pictures                 all of them
 *   npm run pictures -- --stills     without the moving one, which takes the longest
 *
 * docs/pictures/trees.webp    four effects side by side, moving, from web/clips
 * docs/pictures/page.jpg      the page on a wide screen
 * docs/pictures/phone.jpg     and on a phone, the cards and the colours; both also in Hungarian (.hu.jpg)
 * web/preview.jpg             what a link to the demo shows in a chat
 *
 * Needs Chrome and ffmpeg (tools/chrome.js).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FFMPEG, needHelpers, sleep, withChrome } from './chrome.js';

const ROOT = path.join(import.meta.dirname, '..'), PICTURES = path.join(ROOT, 'docs', 'pictures');
const TREES = ['candy_waltz_3d', 'aurora_3d', 'fireworks', 'lava'];

function ffmpeg(...args) {
  const done = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]);
  if (done.status !== 0) throw new Error(String(done.stderr));
}
needHelpers();
fs.mkdirSync(PICTURES, { recursive: true });

// The end is blended into the beginning, so it goes round without a jump.
const LONG = 6, BLEND = 0.8;
const beside = TREES.map((_, k) => `[${k}]fps=14,scale=216:-2,setsar=1[t${k}];`).join('') + TREES.map((_, k) => `[t${k}]`).join('') + `hstack=${TREES.length},split[a][b];`;
if (!process.argv.includes('--stills')) ffmpeg(...TREES.flatMap(id => ['-i', path.join(ROOT, 'web', 'clips', id + '.mp4')]), '-filter_complex',
  `${beside}[a]trim=${BLEND}:${LONG},setpts=PTS-STARTPTS,fps=14[rest];[b]trim=0:${BLEND},setpts=PTS-STARTPTS,fps=14[start];[rest][start]xfade=duration=${BLEND}:offset=${LONG - 2 * BLEND}`,
  '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', '86', '-compression_level', '3', '-loop', '0', path.join(PICTURES, 'trees.webp'));

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stills-')), png = name => path.join(work, name + '.png');
await withChrome(async open => {
  const show = async (address, size, name, act = '') => {
    const page = await open(address, size);
    await page.wait(`document.body.classList.contains('ready')`);
    await page.run('view3d.ready()');
    await page.run(act);
    await sleep(6000);                  // the blend is over, the cards' videos run
    await page.shot(png(name));
    await page.close();
  };
  for (const language of ['en', 'hu']) {
    const phone = { width: 390, height: 800, sharp: 2, phone: true, language };
    await show('?demo#show=old_lights', { width: 1360, height: 800, language }, 'page.' + language);
    await show('?demo#show=aurora_3d', phone, 'cards.' + language);
    await show('?demo#show=galaxy', phone, 'colours.' + language, `document.querySelector('#tune').click()`);
  }
  // Only the tree and the name, for a link in a chat.
  await show('?demo#show=old_lights', { width: 1200, height: 630 }, 'preview', `document.querySelector('#full').click();
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.controls, .corner, #now, #elsewhere { display: none !important } .title { left: 610px !important; top: 195px !important; right: 20px !important } h1 { font-size: 96px !important; max-width: 500px; line-height: 1.05 }' }));
    view3d.lookFrom([3.75, 1.25, 2.65], [1.55, 0.98, 0.45])`);
});
for (const [language, ending] of [['en', '.jpg'], ['hu', '.hu.jpg']]) {
  ffmpeg('-i', png('page.' + language), '-q:v', '4', path.join(PICTURES, 'page' + ending));
  ffmpeg('-i', png('cards.' + language), '-i', png('colours.' + language), '-filter_complex', '[0]pad=iw+40:ih:0:0:0x0d1511[a];[a][1]hstack,scale=-2:1000', '-q:v', '4', path.join(PICTURES, 'phone' + ending));
}
ffmpeg('-i', png('preview'), '-q:v', '3', path.join(ROOT, 'web', 'preview.jpg'));
fs.rmSync(work, { recursive: true, force: true });
for (const name of fs.readdirSync(PICTURES)) console.log(name, Math.round(fs.statSync(path.join(PICTURES, name)).size / 1024) + ' kB');
