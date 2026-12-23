#!/usr/bin/env node
/* Makes what the project shows of itself, all of it from the same three trees:
 *
 *   npm run banner                about five minutes
 *
 * docs/pictures/banner.webp     on top of the README, moving; in Hungarian banner.hu.webp
 * docs/pictures/banner.jpg      the same for those who want nothing to move; banner.hu.jpg
 * web/preview.jpg               what a link shows in a chat, and on GitHub
 * web/icon.png, touch-icon.png, homeassistant/icon.png     from web/icon.svg
 *
 * The trees are filmed picture by picture from the page, on black. Then they are laid
 * over each other like light, with their own glow in the air around them, and the
 * words come on top. Needs Chrome and ffmpeg (lib/chrome.js).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FFMPEG, needHelpers, sleep, withChrome } from './lib/chrome.js';
import { filmOnBlack, playAt } from './lib/in-page.js';

const ROOT = path.join(import.meta.dirname, '..');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
const FPS = 15;
const LENGTH_S = 6;
/** The end is blended into the beginning, so it goes round without a jump. */
const BLEND_S = 0.8;
const BEST_S = 0.5; // the moment for the stills

/** From left to right, the one in front last: what plays, from which second on, how high the tree is in the
 * banner, and where. None of them flashes in these seconds. */
const TREES = [
  { id: 'planes', from: 32.4, high: 600, x: 548, y: 10 },
  { id: 'aurora_surging', from: 8.6, high: 590, x: 965, y: 16 },
  { id: 'candles_drafty', from: 15.2, high: 720, x: 690, y: -34 },
];
const WORDS = {
  en: ['Bring your Christmas tree to life!', 'Light effects that know where every bulb hangs'],
  hu: ['Keltsd életre a karácsonyfádat!', 'Fényeffektek, amelyek minden égő helyét ismerik'],
};
const ENDINGS = { en: '', hu: '.hu' };
/** The two shapes: how large, and how far the trees are moved from where TREES puts them. */
const BANNER = { width: 1440, height: 540, left: 0, down: 0 };
const PREVIEW = { width: 1200, height: 630, left: 95, down: 40 };

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-banner-'));
function ffmpeg(...args) {
  const { status, stderr } = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]);
  if (status !== 0) throw new Error(String(stderr));
}

// ------------------------------------------------------------------- the pictures from the page
/** The canvas is 540 by 720 then, in the corner of the window. */
async function filmTree(open, { id, from }) {
  const folder = path.join(work, id);
  fs.mkdirSync(folder);
  const page = await open('?record', { width: 600, height: 800 });
  await page.wait('!!window.recordClip');
  await page.run(filmOnBlack());
  await sleep(2500);
  for (let number = 0; number < FPS * LENGTH_S; number++) {
    await page.run(playAt(id, from + number / FPS));
    await page.shot(path.join(folder, `${String(number).padStart(3, '0')}.png`));
  }
  await page.close();
}

// ------------------------------------------------------------------------------- the words
const FONTS = [
  ['Fraunces', 'fraunces', 600],
  ['Inter', 'inter', 400],
];
/** Each font has two files: the letters of Hungarian that others do not have, and all the rest. */
const HALVES = [
  ['latin-ext', 'U+0100-02BA'],
  ['latin', 'U+0000-00FF, U+2000-206F'],
];
function fontFace([family, file, weight], [part, range]) {
  const letters = fs.readFileSync(path.join(ROOT, 'web', 'vendor', 'fonts', `${file}-${part}-${weight}-normal.woff2`));
  const source = `url(data:font/woff2;base64,${letters.toString('base64')})`;
  return `@font-face { font-family: ${family}; src: ${source}; unicode-range: ${range}; }`;
}
const icon = fs.readFileSync(path.join(ROOT, 'web', 'icon.svg'), 'utf8');
const TILE = /<rect[^>]*>/;

/** On black, for they are laid over the trees like light. The mark stands in the night itself here, without its tile. */
const wordsPage = ([tagline, more], margin) => `
<style>
  ${FONTS.flatMap(font => HALVES.map(half => fontFace(font, half))).join('\n')}
  body { margin: 0; height: 100vh; display: flex; align-items: center; background: #000; }
  div { margin-left: ${margin}px; }
  svg { display: block; width: 92px; height: 92px; margin-left: -14px; }
  h1 { font: 600 88px/1 Fraunces; letter-spacing: -1.5px; color: #f6efe0; margin: 14px 0 26px; }
  p { font: 600 33px/1.25 Fraunces; color: #f3c68a; margin: 0; }
  small { display: block; font: 400 21px/1.45 Inter; color: #b9c4ba; margin-top: 14px; }
</style>
<div>${icon.replace(TILE, '')}<h1>Magic<br>Fairy Tree</h1><p>${tagline}</p><small>${more}</small></div>`;
const iconPage = svg => `<style>body { margin: 0 } svg { display: block; width: 100vw; height: 100vh }</style>${svg}`;

/** Makes a picture of an HTML text. */
async function draw(open, html, size, file, how) {
  const source = path.join(work, 'drawn.html');
  fs.writeFileSync(source, `<!doctype html><meta charset="utf-8">${html}`);
  const page = await open(pathToFileURL(source).href, size);
  await page.run('document.fonts.ready.then(() => null)');
  await page.shot(file, how);
  await page.close();
}
const wordsFile = (name, language) => path.join(work, `${name}.${language}.png`);

// ------------------------------------------------------------------------------ all together
const MARGIN = 800;                      // so far a tree may stand out of the frame
const LIT = 'blend=all_mode=screen';
/** Everything is added up as light: the trees, their glow, which is they themselves, blurred, and the words. */
function filterFor({ width, height, left, down }) {
  const trees = TREES.map(({ high, x, y }, i) => {
    const room = `pad=${width + 2 * MARGIN}:${height + 2 * MARGIN}:${MARGIN + x - left}:${MARGIN + y + down}:black`;
    return `[${i}]crop=540:720:0:0,scale=-2:${high},format=gbrp,${room},crop=${width}:${height}:${MARGIN}:${MARGIN}[tree${i}]`;
  });
  return [
    ...trees,
    `[tree0][tree1]${LIT}[two]`,
    `[two][tree2]${LIT},split[sharp][soft]`,
    `[soft]gblur=sigma=70:steps=2[glow]`,
    `[3]format=gbrp[words]`,
    `color=0x0d1511:size=${width}x${height}:rate=${FPS},format=gbrp[night]`,
    `[night][glow]${LIT}[air]`,
    `[air][sharp]${LIT}[scene]`,
    `[scene][words]${LIT}:shortest=1`,
  ].join(';');
}
const fromZero = `setpts=PTS-STARTPTS,fps=${FPS}`;
const ROUND = [
  'split[x][y]',
  `[x]trim=${BLEND_S}:${LENGTH_S},${fromZero}[rest]`,
  `[y]trim=0:${BLEND_S},${fromZero}[start]`,
  `[rest][start]xfade=duration=${BLEND_S}:offset=${LENGTH_S - 2 * BLEND_S}`,
].join(';');
const AS_FILM = ['-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', '78', '-compression_level', '4', '-loop', '0'];

function compose(frame, words, more, ...output) {
  const films = TREES.flatMap(({ id }) => ['-framerate', String(FPS), '-i', path.join(work, id, '%03d.png')]);
  const still = ['-loop', '1', '-framerate', String(FPS), '-i', words];
  ffmpeg(...films, ...still, '-filter_complex', filterFor(frame) + more, ...output);
}
const asStill = file => ['-ss', String(BEST_S), '-frames:v', '1', '-q:v', '3', file];

needHelpers();
await withChrome(async open => {
  for (const tree of TREES) {
    console.log('filming', tree.id);
    await filmTree(open, tree);
  }
  for (const [language, words] of Object.entries(WORDS)) {
    await draw(open, wordsPage(words, 84), BANNER, wordsFile('banner', language));
  }
  await draw(open, wordsPage(WORDS.en, 64), PREVIEW, wordsFile('preview', 'en'));
  for (const [file, size] of [['web/icon.png', 96], ['homeassistant/icon.png', 128]]) {
    await draw(open, iconPage(icon), { width: size, height: size }, path.join(ROOT, file), { isSeeThrough: true });
  }
  // An iPhone rounds the corners itself.
  const square = icon.replace(TILE, tile => tile.replace(/ rx="\d+"/, ''));
  await draw(open, iconPage(square), { width: 180, height: 180 }, path.join(ROOT, 'web', 'touch-icon.png'));
});
for (const [language, ending] of Object.entries(ENDINGS)) {
  const words = wordsFile('banner', language), file = path.join(PICTURES, `banner${ending}`);
  compose(BANNER, words, `,${ROUND}`, ...AS_FILM, `${file}.webp`);
  compose(BANNER, words, '', ...asStill(`${file}.jpg`));
}
compose(PREVIEW, wordsFile('preview', 'en'), '', ...asStill(path.join(ROOT, 'web', 'preview.jpg')));
fs.rmSync(work, { recursive: true, force: true });
