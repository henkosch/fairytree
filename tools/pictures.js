#!/usr/bin/env node
/* Takes the pictures of the documents again, from the page as it is now:
 *
 *   npm run pictures                 all of them
 *   npm run pictures -- NAME ...     only these: trees, page, phone, guide-tuning, ...
 *
 * docs/pictures/trees.webp    four effects side by side, moving; trees.jpg for those who want nothing to move
 * docs/pictures/page.jpg      the page on a wide screen
 * docs/pictures/phone.jpg     and on a phone, the cards and the colours
 * docs/pictures/guide-*.jpg   the tools of the page, for the user guide
 *
 * All but the first also in Hungarian (.hu.jpg). The banner is made by banner.js. What is on each
 * still is in lib/stills.js. Lights that are found and a tree that is measured
 * are made up: nothing here looks for real ones.
 *
 * Needs Chrome and ffmpeg (lib/chrome.js).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { needHelpers, sleep, whereItIs, withChrome } from './lib/chrome.js';
import { FILMED, FINE_TREE, filmTree, goRound, picturesIn } from './lib/film.js';
import { PAGE_IS_READY, RELOAD, TREE_IS_READY, filmThis, forget, showBestMoment } from './lib/in-page.js';
import { BEST_SECONDS, STILLS } from './lib/stills.js';
import { ffmpeg, writeMoving } from './lib/webp.js';

const ROOT = path.join(import.meta.dirname, '..');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
/** In the timetable something is on just now: always the same, whenever the pictures are taken. */
const EVENING = 18;
/** Of the file names, by language. */
const ENDINGS = { en: '.jpg', hu: '.hu.jpg' };

// ---------------------------------------------------------- the moving one
/** Side by side, and from which second on: something happens then. */
const SIDE_BY_SIDE = [
  { id: 'smoke_puff', from: 18 },
  { id: 'candles_drafty', from: 15 },
  { id: 'elves', from: 6 },
  { id: 'flood', from: 5 },
];
/** A little more light than in the page, so that the dark tree is still a green one. */
const ROOM = { around: 3, walls: 1 };
const FPS = 15;
const LENGTH_S = 6;
const BLEND_S = 0.8; // so long the end is blended into the beginning
/** A multiple of 16, so that no block of the codec (lib/webp.js) lies in two of them. */
const EACH = { width: 272, height: 368 };
const ALL = { width: SIDE_BY_SIDE.length * EACH.width, height: EACH.height };

async function makeTrees(open, file, still) {
  const films = [];
  for (const one of SIDE_BY_SIDE) {
    console.log('filming', one.id);
    films.push(await filmTree(open, one, { count: FPS * LENGTH_S, fps: FPS, prepare: filmThis(FINE_TREE, ROOM), work }));
  }
  const wide = Math.round((FILMED.height * EACH.width) / EACH.height);
  const small = `crop=${wide}:${FILMED.height}:4:0,scale=${EACH.width}:${EACH.height}:flags=area,setsar=1`;
  const cut = SIDE_BY_SIDE.map((_, i) => `[${i}]${small}[tree${i}]`);
  const names = SIDE_BY_SIDE.map((_, i) => `[tree${i}]`).join('');
  const beside = [...cut, `${names}hstack=${SIDE_BY_SIDE.length},format=rgb24`].join(';');
  const pictures = picturesIn(ffmpeg(...films.flat(), '-filter_complex', beside, '-f', 'rawvideo', '-'), ALL);
  writeMoving(file, goRound(pictures, Math.round(BLEND_S * FPS)), { ...ALL, fps: FPS, quality: 80, work });

  const raw = path.join(work, 'still.raw');
  fs.writeFileSync(raw, pictures[0]);
  const given = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${ALL.width}x${ALL.height}`, '-i', raw];
  ffmpeg(...given, '-q:v', '2', still);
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

const wantsTrees = isWanted({ name: 'trees' });
if (stills.length || wantsTrees) {
  await withChrome(
    async open => {
      if (wantsTrees) await makeTrees(open, path.join(PICTURES, 'trees.webp'), path.join(PICTURES, 'trees.jpg'));
      for (const language of Object.keys(ENDINGS)) {
        for (const still of stills) {
          console.log(`${still.name} ${still.half ?? ''} (${language})`);
          await shoot(open, still, language, shotOf(still, language));
        }
      }
    },
    { env: whereItIs(EVENING) },
  );
}
for (const [language, ending] of Object.entries(ENDINGS)) {
  for (const name of new Set(stills.map(still => still.name))) {
    const halves = stills.filter(still => still.name === name);
    const shots = halves.map(still => shotOf(still, language));
    join(shots, halves[0].size.phone, path.join(PICTURES, name + ending));
  }
}
fs.rmSync(work, { recursive: true, force: true });
for (const name of fs.readdirSync(PICTURES)) {
  console.log(name, `${Math.round(fs.statSync(path.join(PICTURES, name)).size / 1024)} kB`);
}
