#!/usr/bin/env node
/* Makes what the project shows of itself, all of it from the same three trees:
 *
 *   npm run banner                about ten minutes
 *
 * docs/pictures/banner.webp     on top of the README, moving; in Hungarian banner.hu.webp
 * docs/pictures/banner.jpg      the same for those who want nothing to move; banner.hu.jpg
 * frontend/icons/preview.jpg               what a link shows in a chat, and on GitHub
 * frontend/icons/icon.png, touch-icon.png, packaging/homeassistant/icon.png     from frontend/icons/icon.svg
 *
 * The trees are filmed picture by picture from the page, without the room, and once with much light and their own
 * lights off: that is their shape. So they stand in front of each other and of a winter evening, which is a page of
 * its own with the words on it. Needs Chrome and ffmpeg (lib/chrome.js).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { needHelpers, withChrome } from './lib/chrome.js';
import { FILMED, filmTree, goRound, picturesIn, takeStill } from './lib/film.js';
import { filmAlone } from './lib/in-page.js';
import { ffmpeg, writeMoving } from './lib/webp.js';
import { Random } from '../effects/helpers.js';

const ROOT = path.join(import.meta.dirname, '..'), ICONS = path.join(ROOT, 'frontend', 'icons');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
const FPS = 15;
const LENGTH_S = 6;
const BLEND_S = 0.8; // so long the end is blended into the beginning
const BEST_S = 4; // the moment for the stills

/** The one in front last: what plays, from which second on and how fast, how high its picture is in the banner, and
 * where. None of them flashes in these seconds. */
const TREES = [
  { id: 'blades', from: 2, high: 545, x: 680, y: -10 },
  { id: 'echoes_3d', from: 7.6, high: 545, x: 1050, y: -12 },
  { id: 'velvet', from: 3, pace: 1.8, high: 606, x: 842, y: -20 },
];
/** All three are this tree: slim and dense, and wound by hand with enough lights to show a shape. */
const STRINGS = { leds: [250, 250, 250, 250], turns: 16, width: 0.5, seed: 6, from: 'bottom', stacked: true };
const TREE = { tree: 'own', own: STRINGS, fir: 'slim', baubles: true, table: null };
/** How much light there is around them in the evening, and how much shows only their shape. */
const EVENING = 22, BROAD_DAY = 3000;
const WORDS = {
  en: ['Bring your Christmas tree to life!', 'Light that breathes, flows and smoulders. Build your own.'],
  hu: ['Keltsd életre a karácsonyfádat!', 'Lélegző, áramló, füstölgő fények. Alkoss sajátot!'],
};
const ENDINGS = { en: '', hu: '.hu' };
/** The two shapes: how large, how far the trees and the hill are moved from where TREES and HILL put them, and where
 * the words begin. */
const BANNER = { width: 1440, height: 540, left: 0, down: 0, words: [84, 50] };
const PREVIEW = { width: 1200, height: 630, left: 178, down: 62, words: [44, 92] };
/** The hill they stand on: the upper part of an ellipse. */
const HILL = { x: 1220, top: 432, wide: 750, high: 230 };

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

const random = new Random(5);
const between = (least, most) => least + (most - least) * random.random();
const many = (count, one) => Array.from({ length: count }, one).join('');
/** A soft round light or a flake of snow. */
const dot = ([x, y], size, colour, blur) =>
  `<i style="left:${x}px; top:${y}px; width:${size}px; height:${size}px; background:rgba(${colour}); filter:blur(${blur}px)"></i>`;
const LAMPS = ['255,196,110', '255,170,90', '255,120,100', '255,225,170'];
const lamp = () =>
  dot([between(560, 1440), between(150, 400)], between(14, 62), `${random.choice(LAMPS)},${between(0.05, 0.2)}`, between(1, 5));
function flake() {
  const size = between(1, 4);
  return dot([between(0, 1440), between(0, 500)], size, `255,255,255,${between(0.15, 0.7)}`, size > 3 ? 1 : 0.4);
}
const LIGHTS = many(34, lamp), SNOW = many(150, flake);

/** The winter evening with the words. The mark stands in it without its tile. */
const eveningPage = ([tagline, more], { height, left, down, words: [x, y] }) => `
<style>
  ${FONTS.flatMap(font => HALVES.map(half => fontFace(font, half))).join('\n')}
  body { margin: 0; height: ${height}px; overflow: hidden; position: relative;
    background: linear-gradient(#0a1433, #16265a 45%, #3a3f7a 72%, #6d5a86 84%); }
  .moved { position: absolute; left: ${-left}px; top: ${down}px; width: 1440px; }
  .glow { position: absolute; inset: 0;
    background: radial-gradient(ellipse 520px 300px at ${1010 - left}px ${400 + down}px, rgba(255, 190, 110, 0.3), transparent); }
  i, .hill { position: absolute; border-radius: 50%; }
  .far { left: -420px; top: 474px; width: 1300px; height: 420px; background: linear-gradient(#8f9bd6, #5a68ad 40%); }
  .near { left: ${HILL.x - HILL.wide}px; top: ${HILL.top}px; width: ${2 * HILL.wide}px; height: ${2 * HILL.high}px;
    background: linear-gradient(#dfe4ff, #a9b4e6 22%, #7f8bc9 50%); }
  .words { position: absolute; left: ${x}px; top: ${y}px; text-shadow: 0 1px 14px rgba(5, 10, 35, 0.6); }
  svg { display: block; width: 92px; height: 92px; margin-left: -14px; }
  h1 { font: 600 88px/1 Fraunces; letter-spacing: -1.5px; color: #fffaf0; margin: 14px 0 22px; }
  p { font: 600 33px/1.25 Fraunces; color: #ffd591; margin: 0; }
  small { display: block; font: 400 21px/1.45 Inter; color: #e4e9ff; margin-top: 12px; }
</style>
<div class="glow"></div>
<div class="moved">${LIGHTS}<div class="hill far"></div><div class="hill near"></div>${SNOW}</div>
<div class="words">${icon.replace(TILE, '')}<h1>Magic<br>Fairy Tree</h1><p>${tagline}</p><small>${more}</small></div>`;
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
const eveningFile = (name, language) => path.join(work, `${name}.${language}.png`);

// ------------------------------------------------------------------------------ all together
/** A tree of TREES at its size in a shape: its place there, and the pictures of it, r, g, b for every pixel. */
function treeIn({ left, down }, { high, x, y }, film) {
  const width = 2 * Math.round((high * FILMED.width) / FILMED.height / 2);
  const cut = `crop=${FILMED.width}:${FILMED.height}:0:0,scale=${width}:${high}:flags=area`;
  const bytes = ffmpeg(...film, '-vf', cut, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
  return { x: x - left, y: y + down, width, height: high, pictures: picturesIn(bytes, { width, height: high }) };
}
/** Two lights together, 0 to 255 each. */
const lit = (one, other) => 255 - ((255 - one) * (255 - other)) / 255;
/** The page's darkest is not quite black. */
const NIGHT = 3;
/** From this light on a pixel of the shape is tree and nothing else. */
const SOLID = 150;
/** For every pixel of a tree how much of what is behind it is hidden, 0 to 1. */
function coverOf(shape) {
  const covers = new Float32Array(shape.length / 3);
  for (let i = 0; i < covers.length; i++) {
    const light = Math.max(shape[3 * i], shape[3 * i + 1], shape[3 * i + 2]) - NIGHT;
    covers[i] = Math.min(1, Math.max(0, light / SOLID));
  }
  return covers;
}

/** Calls use(at, i) for every pixel of a tree that is in the picture: its place there and in the tree. */
function eachPixel({ width, height }, tree, use) {
  for (let row = Math.max(0, -tree.y); row < Math.min(tree.height, height - tree.y); row++) {
    for (let column = Math.max(0, -tree.x); column < Math.min(tree.width, width - tree.x); column++) {
      use((row + tree.y) * width + column + tree.x, row * tree.width + column);
    }
  }
}
/** The average colour of a tree, its brightest part as 1. */
function hueOf(picture, covers) {
  const sums = [0, 0, 0];
  covers.forEach((cover, i) => {
    if (cover === 1) for (let c = 0; c < 3; c++) sums[c] += picture[3 * i + c];
  });
  return sums.map(sum => sum / Math.max(...sums));
}
const FOOT = 0.905; // so far down in its picture a tree stands
const bell = (x, y) => Math.exp(-(x * x + y * y));
/** How much of the light of a tree falls on each pixel of the hill, and how much of its shadow: [at, light, shadow]. */
function snowBelow({ width, height, left, down }, tree) {
  const foot = [tree.x + tree.width / 2, tree.y + FOOT * tree.height], pixels = [];
  for (let y = Math.round(foot[1] - 60); y < height; y++) {
    for (let x = 0; x < width; x++) {
      const across = (x + left - HILL.x) / HILL.wide;
      if (y < down + HILL.top + HILL.high * (1 - Math.sqrt(Math.max(0, 1 - across ** 2)))) continue;
      const light = bell((x - foot[0]) / 230, (y - foot[1] - 8) / 46);
      if (light > 0.01) pixels.push([y * width + x, light, 0.45 * bell((x - foot[0]) / 70, (y - foot[1]) / 11)]);
    }
  }
  return pixels;
}
function lightSnow(picture, snow, hue) {
  for (const [at, light, shadow] of snow) {
    for (let c = 0; c < 3; c++) {
      const own = picture[3 * at + c] * (1 - shadow) * (1 - 0.35 * light * (1 - hue[c]));
      picture[3 * at + c] = Math.min(255, own + 70 * light * hue[c]);
    }
  }
}

/** The three trees of a shape, from the back to the front, with all that stays the same in every picture. */
function openShape(shape, films, outline) {
  const trees = TREES.map((one, i) => {
    const tree = treeIn(shape, one, films[i]);
    const covers = coverOf(treeIn(shape, one, ['-i', outline]).pictures[0]);
    return { ...tree, covers, snow: snowBelow(shape, tree) };
  });
  return { shape, trees };
}
/** A little brighter than on the page: there the room is dark, and the eye gets used to it. */
const BRIGHTER = 1.12;
/** The evening with the trees in it, as they are in the picture of that number. */
function pictureOf({ shape, trees }, evening, number) {
  const picture = Float32Array.from(evening);
  for (const tree of trees) lightSnow(picture, tree.snow, hueOf(tree.pictures[number], tree.covers));
  for (const tree of trees) {
    const light = tree.pictures[number];
    eachPixel(shape, tree, (at, i) => {
      for (let c = 0; c < 3; c++) {
        const behind = picture[3 * at + c] * (1 - tree.covers[i]);
        picture[3 * at + c] = lit(behind, Math.min(255, BRIGHTER * Math.max(0, light[3 * i + c] - NIGHT)));
      }
    });
  }
  return Buffer.from(Uint8Array.from(picture, Math.round));
}
const eveningOf = (name, language) =>
  ffmpeg('-i', eveningFile(name, language), '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
function writeStill(opened, evening, file, quality) {
  const { width, height } = opened.shape, raw = path.join(work, 'still.raw');
  fs.writeFileSync(raw, pictureOf(opened, evening, Math.round(BEST_S * FPS)));
  const given = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', raw];
  ffmpeg(...given, '-q:v', String(quality), '-qmin', '1', file);
}
function writeFilm(opened, evening, file) {
  const pictures = opened.trees[0].pictures.map((_, number) => pictureOf(opened, evening, number));
  const { width, height } = opened.shape;
  writeMoving(file, goRound(pictures, Math.round(BLEND_S * FPS)), { width, height, fps: FPS, quality: 70, isFirstExact: true, work });
}

needHelpers();
const films = [], outline = path.join(work, 'outline.png');
await withChrome(async open => {
  for (const tree of TREES) {
    console.log('filming', tree.id);
    films.push(await filmTree(open, tree, { count: FPS * LENGTH_S, fps: FPS, prepare: filmAlone(TREE, { around: EVENING }), work }));
  }
  await takeStill(open, { prepare: filmAlone(TREE, { around: BROAD_DAY, isOff: true }), file: outline });
  for (const [language, words] of Object.entries(WORDS)) {
    await draw(open, eveningPage(words, BANNER), BANNER, eveningFile('banner', language));
  }
  await draw(open, eveningPage(WORDS.en, PREVIEW), PREVIEW, eveningFile('preview', 'en'));
  for (const [file, size] of [['frontend/icons/icon.png', 96], ['packaging/homeassistant/icon.png', 128]]) {
    await draw(open, iconPage(icon), { width: size, height: size }, path.join(ROOT, file), { isSeeThrough: true });
  }
  // An iPhone rounds the corners itself.
  const square = icon.replace(TILE, tile => tile.replace(/ rx="\d+"/, ''));
  await draw(open, iconPage(square), { width: 180, height: 180 }, path.join(ICONS, 'touch-icon.png'));
});
const banner = openShape(BANNER, films, outline);
for (const [language, ending] of Object.entries(ENDINGS)) {
  console.log('banner', language);
  const evening = eveningOf('banner', language);
  writeFilm(banner, evening, path.join(PICTURES, `banner${ending}.webp`));
  writeStill(banner, evening, path.join(PICTURES, `banner${ending}.jpg`), 1);
}
const PREVIEW_QUALITY = 2; // some chats take no larger one than 300 kB
writeStill(openShape(PREVIEW, films, outline), eveningOf('preview', 'en'), path.join(ICONS, 'preview.jpg'), PREVIEW_QUALITY);
fs.rmSync(work, { recursive: true, force: true });
