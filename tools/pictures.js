#!/usr/bin/env node
/* Takes the pictures of the documents again, from the page as it is now:
 *
 *   npm run pictures                 all of them
 *   npm run pictures -- NAME ...     only these: trees, page, phone, preview, guide-tuning, ...
 *
 * docs/pictures/trees.webp    four effects side by side, moving, from web/clips
 * docs/pictures/page.jpg      the page on a wide screen
 * docs/pictures/phone.jpg     and on a phone, the cards and the colours
 * docs/pictures/guide-*.jpg   the tools of the page, for the user guide
 * web/preview.jpg             what a link to the demo shows in a chat
 *
 * All but the first and the last also in Hungarian (.hu.jpg). What is on each
 * still is in lib/stills.js. Lights that are found and a tree that is measured
 * are made up: nothing here looks for real ones.
 *
 * Needs Chrome and ffmpeg (lib/chrome.js).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FFMPEG, needHelpers, sleep, withChrome } from './lib/chrome.js';
import { PAGE_IS_READY, RELOAD, TREE_IS_READY, forget, showBestMoment } from './lib/in-page.js';
import { BEST_SECONDS, PREVIEW, STILLS } from './lib/stills.js';

const ROOT = path.join(import.meta.dirname, '..');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
/** In the timetable something is on just now: always the same, whenever the pictures are taken. */
const EVENING = 18;
/** Of the file names, by language. */
const ENDINGS = { en: '.jpg', hu: '.hu.jpg' };

function ffmpeg(...args) {
  const { status, stderr } = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]);
  if (status !== 0) throw new Error(String(stderr));
}

// ---------------------------------------------------------- the moving one
/** Side by side, and from which second of its clip each begins: where it is full of light. */
const SIDE_BY_SIDE = [
  ['blades', 1],
  ['blaze_gusty', 0.9],
  ['flood', 1],
  ['echoes_3d', 0.2],
];
const LENGTH_S = 6;
/** The end is blended into the beginning, so it goes round without a jump. */
const BLEND_S = 0.8;
const FPS = 14;

function makeTrees(file) {
  const inputs = SIDE_BY_SIDE.flatMap(([id]) => ['-i', path.join(ROOT, 'web', 'clips', `${id}.mp4`)]);
  const fromZero = `setpts=PTS-STARTPTS,fps=${FPS}`;
  const cut = SIDE_BY_SIDE.map(([, from], i) => `[${i}]trim=start=${from},${fromZero},scale=276:-2,setsar=1[tree${i}]`);
  const names = SIDE_BY_SIDE.map((_, i) => `[tree${i}]`).join('');
  const steps = [
    ...cut,
    `${names}hstack=${SIDE_BY_SIDE.length},split[a][b]`,
    `[a]trim=${BLEND_S}:${LENGTH_S},${fromZero}[rest]`,
    `[b]trim=0:${BLEND_S},${fromZero}[start]`,
    `[rest][start]xfade=duration=${BLEND_S}:offset=${LENGTH_S - 2 * BLEND_S}`,
  ];
  const small = ['-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', '85', '-compression_level', '3', '-loop', '0'];
  ffmpeg(...inputs, '-filter_complex', steps.join(';'), ...small, file);
}

// ------------------------------------------------------------------ the stills
/** Takes one of STILLS: the page as it is after everything was done on it. */
async function shoot(open, { address, size, before = '', act = [], live = false }, language, file) {
  const page = await open(address, { ...size, language, before: `${forget()};\n${before}` });
  const ready = async () => {
    await page.wait(PAGE_IS_READY);
    await page.run(TREE_IS_READY);
  };
  await ready();
  for (const script of act) {
    await page.run(script);
    await sleep(script === RELOAD ? 1500 : 700);
    if (script === RELOAD) await ready();
  }
  await sleep(4000); // blends are over, and the cards' videos are there
  if (!live) {
    await page.run(showBestMoment(BEST_SECONDS));
    await sleep(450);
  }
  await page.shot(file);
  await page.close();
}
/** Two halves side by side, or a picture as it is, only smaller. */
function join([first, second], isOfPhone, file) {
  const quality = ['-q:v', '4'];
  if (second) {
    const beside = '[0]pad=iw+40:ih:0:0:0x0d1511[left];[left][1]hstack,scale=-2:1000';
    ffmpeg('-i', first, '-i', second, '-filter_complex', beside, ...quality, file);
  } else {
    ffmpeg('-i', first, ...(isOfPhone ? ['-vf', 'scale=600:-2'] : []), ...quality, file);
  }
}

needHelpers();
fs.mkdirSync(PICTURES, { recursive: true });
const asked = process.argv.slice(2);
const isWanted = ({ name }) => !asked.length || asked.includes(name);
const stills = STILLS.filter(isWanted);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stills-'));
const shotOf = ({ name, half = 'whole' }, language) => path.join(work, `${name}.${half}.${language}.png`);

if (isWanted({ name: 'trees' })) makeTrees(path.join(PICTURES, 'trees.webp'));
if (stills.length || isWanted(PREVIEW)) {
  await withChrome(
    async open => {
      for (const language of Object.keys(ENDINGS)) {
        for (const still of stills) {
          console.log(`${still.name} ${still.half ?? ''} (${language})`);
          await shoot(open, still, language, shotOf(still, language));
        }
      }
      if (isWanted(PREVIEW)) await shoot(open, PREVIEW, 'en', shotOf(PREVIEW, 'en'));
    },
    { hour: EVENING },
  );
}
for (const [language, ending] of Object.entries(ENDINGS)) {
  for (const name of new Set(stills.map(still => still.name))) {
    const halves = stills.filter(still => still.name === name);
    const shots = halves.map(still => shotOf(still, language));
    join(shots, halves[0].size.phone, path.join(PICTURES, name + ending));
  }
}
if (isWanted(PREVIEW)) ffmpeg('-i', shotOf(PREVIEW, 'en'), '-q:v', '3', path.join(ROOT, 'web', 'preview.jpg'));
fs.rmSync(work, { recursive: true, force: true });
for (const name of fs.readdirSync(PICTURES)) {
  console.log(name, `${Math.round(fs.statSync(path.join(PICTURES, name)).size / 1024)} kB`);
}
