#!/usr/bin/env node
/* Makes what the project shows of itself, all of it from the same three trees:
 *
 *   npm run banner                about five minutes
 *
 * docs/pictures/banner.webp     on top of the README, moving; in Hungarian banner.hu.webp
 * docs/pictures/banner.jpg      the same for those who want nothing to move; banner.hu.jpg
 * frontend/icons/preview.jpg               what a link shows in a chat, and on GitHub
 * frontend/icons/icon.png, touch-icon.png, packaging/homeassistant/icon.png     from frontend/icons/icon.svg
 *
 * The trees are filmed picture by picture from the page, on black. Then they are laid
 * over each other like light, with their own glow in the air around them, and the
 * words come on top. Needs Chrome and ffmpeg (lib/chrome.js).
 *
 * The night behind them is a long, dark and soft gradient, where every step that is left out shows as a band. So
 * it is worked out finer than a picture can be and gets a little grain, which hides the steps there are; it stands
 * still, so that its first picture can be kept exactly (lib/webp.js).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { needHelpers, withChrome } from './lib/chrome.js';
import { FILMED, filmTree, goRound, picturesIn } from './lib/film.js';
import { filmOnBlack } from './lib/in-page.js';
import { ffmpeg, writeMoving } from './lib/webp.js';
import { Random } from '../effects/helpers.js';

const ROOT = path.join(import.meta.dirname, '..'), ICONS = path.join(ROOT, 'frontend', 'icons');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
const FPS = 15;
const LENGTH_S = 6;
const BLEND_S = 0.8; // so long the end is blended into the beginning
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
  const letters = fs.readFileSync(path.join(ROOT, 'frontend', 'vendor', 'fonts', `${file}-${part}-${weight}-normal.woff2`));
  const source = `url(data:font/woff2;base64,${letters.toString('base64')})`;
  return `@font-face { font-family: ${family}; src: ${source}; unicode-range: ${range}; }`;
}
const icon = fs.readFileSync(path.join(ICONS, 'icon.svg'), 'utf8');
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
const MARGIN = 800; // so far a tree may stand out of the frame
/** The three trees over each other, as ffmpeg reads them: each picture as r, g, b for every pixel. */
function treesIn({ width, height, left, down }, films) {
  const trees = TREES.map(({ high, x, y }, i) => {
    const room = `pad=${width + 2 * MARGIN}:${height + 2 * MARGIN}:${MARGIN + x - left}:${MARGIN + y + down}:black`;
    const cut = `crop=${FILMED.width}:${FILMED.height}:0:0`;
    return `[${i}]${cut},scale=-2:${high},format=gbrp,${room},crop=${width}:${height}:${MARGIN}:${MARGIN}[tree${i}]`;
  });
  const lit = 'blend=all_mode=screen';
  const all = [...trees, `[tree0][tree1]${lit}[two]`, `[two][tree2]${lit},format=rgb24`].join(';');
  return ffmpeg(...films.flat(), '-filter_complex', all, '-f', 'rawvideo', '-');
}
/** The light of the trees in the air around them: they themselves, blurred, and the average of all pictures. Each
 * colour has 16 bits: with 8 there would be steps already. */
function glowOf(trees, { width, height }) {
  const file = path.join(work, 'trees.raw');
  fs.writeFileSync(file, trees);
  const count = trees.length / (3 * width * height);
  const steps = `format=gbrp16le,gblur=sigma=70:steps=2,tmix=frames=${count},select=eq(n\\,${count - 1}),format=rgb48le`;
  const given = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', file];
  const bytes = ffmpeg(...given, '-vf', steps, '-frames:v', '1', '-f', 'rawvideo', '-');
  return Float32Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readUInt16LE(2 * i) / 257);
}

/** Two lights together, 0 to 255 each. */
const lit = (one, other) => 255 - ((255 - one) * (255 - other)) / 255;
const NIGHT = [0x0d, 0x15, 0x11];
/** How far the grain goes to either side, in steps of a colour. Less is gone when the picture is shown smaller. */
const GRAIN = 1.3;
/** The night with the glow in it and the words before it, which is the same in all pictures. */
function backgroundOf(glow, words) {
  const chance = new Random(1);
  const picture = Buffer.alloc(glow.length);
  let grain = 0;
  for (let at = 0; at < glow.length; at++) {
    // One grain for the three colours of a pixel: it is brighter or darker, but not of another colour.
    if (at % 3 === 0) grain = GRAIN * bellShaped(chance);
    const air = Math.round(lit(NIGHT[at % 3], glow[at]) + grain);
    picture[at] = Math.round(lit(Math.max(0, air), words[at]));
  }
  return picture;
}
/** A number around 0 by chance, mostly between -1 and 1 (Box and Muller). */
const bellShaped = chance =>
  Math.sqrt(-2 * Math.log(1 - chance.random())) * Math.cos(2 * Math.PI * chance.random());

/** Everything is added up as light. */
const before = (background, trees) => trees.map((value, at) => Math.round(lit(background[at], value)));

/** All pictures of a shape: its trees, and the glow of them. */
function openShape(shape, films) {
  const bytes = treesIn(shape, films);
  return { shape, trees: picturesIn(bytes, shape), glow: glowOf(bytes, shape) };
}
function wordsOf(name, language) {
  return ffmpeg('-i', wordsFile(name, language), '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
}
function writeStill({ shape, trees }, background, file, quality) {
  const raw = path.join(work, 'still.raw');
  fs.writeFileSync(raw, before(background, trees[Math.round(BEST_S * FPS)]));
  const given = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${shape.width}x${shape.height}`, '-i', raw];
  ffmpeg(...given, '-q:v', String(quality), '-qmin', '1', file);
}
function writeFilm({ shape, trees }, background, file) {
  const pictures = goRound(trees, Math.round(BLEND_S * FPS)).map(one => before(background, one));
  writeMoving(file, pictures, { ...shape, fps: FPS, quality: 70, isFirstExact: true, work });
}

needHelpers();
const films = [];
await withChrome(async open => {
  for (const tree of TREES) {
    console.log('filming', tree.id);
    films.push(await filmTree(open, tree, { count: FPS * LENGTH_S, fps: FPS, prepare: filmOnBlack(), work }));
  }
  for (const [language, words] of Object.entries(WORDS)) {
    await draw(open, wordsPage(words, 84), BANNER, wordsFile('banner', language));
  }
  await draw(open, wordsPage(WORDS.en, 64), PREVIEW, wordsFile('preview', 'en'));
  for (const [file, size] of [['frontend/icons/icon.png', 96], ['packaging/homeassistant/icon.png', 128]]) {
    await draw(open, iconPage(icon), { width: size, height: size }, path.join(ROOT, file), { isSeeThrough: true });
  }
  // An iPhone rounds the corners itself.
  const square = icon.replace(TILE, tile => tile.replace(/ rx="\d+"/, ''));
  await draw(open, iconPage(square), { width: 180, height: 180 }, path.join(ICONS, 'touch-icon.png'));
});
const banner = openShape(BANNER, films);
for (const [language, ending] of Object.entries(ENDINGS)) {
  console.log('banner', language);
  const background = backgroundOf(banner.glow, wordsOf('banner', language));
  writeFilm(banner, background, path.join(PICTURES, `banner${ending}.webp`));
  writeStill(banner, background, path.join(PICTURES, `banner${ending}.jpg`), 1);
}
const preview = openShape(PREVIEW, films);
const PREVIEW_QUALITY = 2; // some chats take no larger one than 300 kB
writeStill(preview, backgroundOf(preview.glow, wordsOf('preview', 'en')), path.join(ICONS, 'preview.jpg'), PREVIEW_QUALITY);
fs.rmSync(work, { recursive: true, force: true });
