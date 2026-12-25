#!/usr/bin/env node
/* Makes the films and pictures of the landing page, in landing/:
 *
 *   npm run landing -- FOLDER       all of it, with the films in this folder
 *   npm run landing -- FOLDER NAME  only this film (FILMS), or `trees`, the moments of the real tree
 *   npm run landing                 all but what comes from the films
 *
 * films/<film>.*.mp4      each film in English and Hungarian, small enough for the web. They differ only in the card at
 *                         the end: all before it is the same to the byte, so git keeps it once
 * pictures/<film>*.avif   a still of each film, in two sizes; *.webp for older browsers
 * pictures/cloud-scene*   another still of the first one, for its own place on the page
 * pictures/real-*.mp4     the real tree with one effect each, without a sound, and its first picture as *.webp
 * pictures/cloud.mp4      a quiet moment of the first one, which moves to and fro without a sound
 * docs/pictures/real.webp  for the README: the real tree four times side by side, each with another effect
 * pictures/phone.*.webp   the page on a phone
 * pictures/share.*.jpg    what a link shows in a chat, with the words of each page
 * icons/mark.svg          the tree of the icon without its dark tile
 * icons/*.png             from frontend/icons/icon.svg
 *
 * FOLDER has a folder for each film (FILMS), and the newest *.en.mp4 in it is taken, with the *.hu.mp4 of the
 * same name. Needs Chrome and ffmpeg (lib/chrome.js).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FFMPEG, needHelpers, sleep, withChrome } from './lib/chrome.js';
import { PAGE_IS_READY, TREE_IS_READY } from './lib/in-page.js';
import { ffmpeg, writeMoving } from './lib/webp.js';

const ROOT = path.join(import.meta.dirname, '..'), LANDING = path.join(ROOT, 'landing');
const PICTURES = path.join(LANDING, 'pictures');
/** Each page with its language. */
const PAGES = { en: 'index.html', hu: 'hu/index.html', de: 'de/index.html' };

/** The folder of each film, the second of its still, and how small it gets (`crf`: more is smaller). If `npm run privacy`
 * finds an address in a film, it is there by chance: with a little more or less it is gone. */
const FILMS = {
  cloud: { folder: 'termeszet', still_s: 28.2, scene_s: 14.6, crf: 30.2, fps: 24 },
  train: { folder: 'vonat', still_s: 12.9, crf: 30.2, fps: 24 },
  fairy: { folder: 'tunder', still_s: 17.5, crf: 30, fps: 24 },
  real: { folder: 'igazi-rovid', still_s: 19, crf: 27.5, fps: 30 },
};
/** The moment that moves begins with the still. */
const QUIET = { film: 'cloud', lasts_s: 1.3, slower: 2, width: 640 };
/** What a phone can surely play. Left alone the codec may ask for the highest level there is, and an iPhone then shows
 * nothing at all. */
const FOR_PHONES = ['-profile:v', 'high', '-level', '4.0'];
/** Four moments of the long film of the real tree: the effect, and the second at which it is seen. The end of each melts
 * into its beginning. */
const REAL = { folder: 'igazi', from_s: { aurora_surging: 21, blades: 42.5, planes: 65, vortex: 58 }, lasts_s: 4, melts_s: 0.5 };
/** It plays before all of it is there, and does not say where it comes from. */
const FOR_THE_WEB = ['-movflags', '+faststart', '-map_metadata', '-1'];
/** The languages the films are in. */
const SPOKEN = ['en', 'hu'];
/** The picture of a film grows soft this long before the first letter of its card. */
const SOFT_S = 0.5;

// ------------------------------------------------------------------------------- out of the films
function newestIn(folder) {
  const films = fs.readdirSync(folder).filter(name => name.endsWith('.en.mp4'));
  if (!films.length) throw new Error(`no *.en.mp4 in ${folder}`);
  const age = name => fs.statSync(path.join(folder, name)).mtimeMs;
  return path.join(folder, films.sort((a, b) => age(b) - age(a))[0]);
}
/** All pictures of a film one after the other, small and grey: a byte for each pixel. */
const SMALL = { width: 180, height: 320, bytes: 180 * 320 };
function smallPicturesOf(film, fps) {
  const how = ['-vf', `fps=${fps},scale=${SMALL.width}:${SMALL.height}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'];
  const { status, stdout } = spawnSync(FFMPEG, ['-v', 'error', '-i', film, ...how], { maxBuffer: 1e9 });
  if (status !== 0) throw new Error(`${film} cannot be read; is it still being made?`);
  return stdout;
}
const inLanguage = (film, language) => film.replace(/\.en\.mp4$/, `.${language}.mp4`);
/** The number of pictures before the card: with its first letter a film begins to differ from the same in the other language. */
function picturesBeforeCard(film, fps) {
  const [one, other] = SPOKEN.map(language => smallPicturesOf(inLanguage(film, language), fps));
  const differs = one.findIndex((level, at) => Math.abs(level - other[at]) > 40);
  if (differs < 0) throw new Error(`${film} is the same in all languages`);
  return Math.floor(differs / SMALL.bytes) - SOFT_S * fps;
}
/** The story is made once and the card for each language, and then they are put together. */
function takeFilm(name, film, { crf, fps }) {
  const story = picturesBeforeCard(film, fps);
  const take = (from, trim, part) => {
    const picture = ['-vf', `trim=${trim},setpts=PTS-STARTPTS,fps=${fps},scale=720:-2:flags=lanczos`, '-pix_fmt', 'yuv420p'];
    const codec = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), ...FOR_PHONES];
    ffmpeg('-i', from, '-an', ...picture, ...codec, path.join(work, part));
  };
  take(film, `end_frame=${story}`, 'story.mp4');
  for (const language of SPOKEN) {
    take(inLanguage(film, language), `start_frame=${story}`, 'card.mp4');
    const list = path.join(work, 'parts.txt');
    fs.writeFileSync(list, `file 'story.mp4'\nduration ${story / fps}\nfile 'card.mp4'\n`);
    const parts = ['-f', 'concat', '-i', list, '-i', film, '-map', '0:v', '-map', '1:a', '-c:v', 'copy'];
    const sound = ['-c:a', 'aac', '-b:a', '96k', '-ar', '48000'];
    ffmpeg(...parts, ...sound, ...FOR_THE_WEB, path.join(LANDING, 'films', `${name}.${language}.mp4`));
  }
}
function takeStills(name, film, still_s) {
  for (const [ending, width] of [['', 1080], ['-small', 640]]) {
    const still = ['-ss', String(still_s), '-i', film, '-frames:v', '1', '-vf', `scale=${width}:-2:flags=lanczos,format=yuv420p`];
    const file = path.join(PICTURES, `${name}${ending}`);
    ffmpeg(...still, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '36', '-cpu-used', '3', `${file}.avif`);
    ffmpeg(...still, '-quality', '78', `${file}.webp`);
  }
}
/** Forward and back again, so that the end is the beginning. */
function takeQuietMoment(film, still_s) {
  const slow = `scale=${QUIET.width}:-2:flags=lanczos,setpts=${QUIET.slower}*PTS,minterpolate=fps=24:mi_mode=blend`;
  const andBack = `${slow},split[a][b];[b]reverse[c];[a][c]concat,format=yuv420p`;
  const codec = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', ...FOR_PHONES, ...FOR_THE_WEB];
  const from = ['-ss', String(still_s), '-t', String(QUIET.lasts_s), '-i', film];
  ffmpeg(...from, '-an', '-filter_complex', andBack, ...codec, path.join(PICTURES, `${QUIET.film}.mp4`));
}
/** One of the moments of the real tree as filters, from input `i` to [t`i`]: what comes after the end lies over the
 * beginning, and goes. */
function loopOf(i, { fps, size, crop }) {
  const { lasts_s, melts_s } = REAL;
  const part = (from, trim, to) => `[${from}${i}]trim=${trim},setpts=PTS-STARTPTS,fps=${fps}[${to}${i}]`;
  return [
    `[${i}:v]fps=${fps},crop=${crop},scale=${size}:flags=lanczos,split[a${i}][b${i}]`,
    part('a', melts_s, 'rest'),
    part('b', `0:${melts_s}`, 'start'),
    `[rest${i}][start${i}]xfade=duration=${melts_s}:offset=${lasts_s - melts_s}[t${i}]`,
  ].join(';');
}
const momentOf = (film, from_s) => ['-ss', String(from_s), '-t', String(REAL.lasts_s + REAL.melts_s), '-i', film];
/** Side by side for the README. */
function takeRealRow(film) {
  const each = { width: 270, height: 420, fps: 12 };
  const moments = Object.values(REAL.from_s);
  const how = { fps: each.fps, size: `${each.width}:${each.height}`, crop: '1028:1600:26:30' };
  const row = `${moments.map((_, i) => `[t${i}]`).join('')}hstack=${moments.length},format=rgb24`;
  const filters = [...moments.map((_, i) => loopOf(i, how)), row].join(';');
  const all = ffmpeg(...moments.flatMap(from => momentOf(film, from)), '-filter_complex', filters, '-f', 'rawvideo', '-');
  const width = each.width * moments.length, { height, fps } = each, bytes = width * height * 3;
  const pictures = Array.from({ length: all.length / bytes }, (_, i) => all.subarray(i * bytes, (i + 1) * bytes));
  writeMoving(path.join(ROOT, 'docs', 'pictures', 'real.webp'), pictures, { width, height, fps, quality: 62, work });
}
/** Each by itself for the landing page, as large as the effects beside it. */
function takeRealClips(film) {
  const filters = `${loopOf(0, { fps: 30, size: '360:480', crop: '1080:1440:0:40' })};[t0]format=yuv420p`;
  const codec = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', '26', ...FOR_PHONES, ...FOR_THE_WEB];
  for (const [effect, from_s] of Object.entries(REAL.from_s)) {
    const file = path.join(PICTURES, `real-${effect}`);
    ffmpeg(...momentOf(film, from_s), '-filter_complex', filters, '-an', ...codec, `${file}.mp4`);
    ffmpeg('-i', `${file}.mp4`, '-frames:v', '1', '-quality', '80', `${file}.webp`);
  }
}
function takeFrom(films) {
  fs.mkdirSync(path.join(LANDING, 'films'), { recursive: true });
  for (const [name, how] of Object.entries(FILMS)) {
    if (only && name !== only) continue;
    const { folder, still_s, scene_s } = how;
    const film = newestIn(path.join(films, folder));
    console.log(name, path.basename(film));
    takeFilm(name, film, how);
    takeStills(name, film, still_s);
    if (scene_s) takeStills(`${name}-scene`, film, scene_s);
    if (name === QUIET.film) takeQuietMoment(film, still_s);
  }
  if (only && only !== 'trees') return;
  const film = newestIn(path.join(films, REAL.folder));
  takeRealRow(film);
  takeRealClips(film);
}

// ------------------------------------------------------------------------------- the phone
/** The demo as somebody sees it who has just chosen an effect. */
async function takePhone(open, language, file) {
  const page = await open('?demo#show=aurora_surging', { width: 390, height: 780, sharp: 2, phone: true, language });
  await page.wait(PAGE_IS_READY);
  await page.run(TREE_IS_READY);
  await sleep(6000); // the blend is over, and the cards' videos are there
  const shot = path.join(work, `phone.${language}.png`);
  await page.shot(shot);
  await page.close();
  ffmpeg('-i', shot, '-vf', 'scale=640:-2:flags=lanczos', '-quality', '82', file);
}

// ------------------------------------------------------------------------------- the words on a picture
const data = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
const FONTS = path.join(ROOT, 'frontend', 'vendor', 'fonts');
/** Each half of the font: the letters of Hungarian that others do not have, and all the rest. */
const HALVES = { 'latin-ext': 'U+0100-02BA', latin: 'U+0000-00FF, U+2000-206F' };
const fontFaces = Object.entries(HALVES).map(([half, range]) => {
  const source = data(path.join(FONTS, `fraunces-${half}-600-normal.woff2`), 'font/woff2');
  return `@font-face { font-family: Fraunces; font-weight: 600; src: url(${source}); unicode-range: ${range}; }`;
});
/** The line below the name, from the page itself. */
function taglineOf(page) {
  const text = fs.readFileSync(path.join(LANDING, page), 'utf8');
  return /<p class="tagline">([^]*?)<\/p>/.exec(text)[1];
}
const SHARE = { width: 1200, height: 630 };
/** The tree out of the film, and its light on the wall behind the words. */
const sharePage = tagline => `
<style>
  ${fontFaces.join('\n')}
  body { margin: 0; height: 630px; overflow: hidden; position: relative; background: #07090f; }
  img { position: absolute; }
  .light { left: -60px; top: -500px; width: 1320px; height: 1600px; filter: blur(90px) saturate(1.3); opacity: 0.42; }
  .film { right: 0; top: -252px; width: 570px;
    mask-image: linear-gradient(90deg, transparent, #000 34%); }
  .words { position: absolute; left: 64px; top: 0; width: 640px; height: 630px; display: flex; flex-direction: column;
    justify-content: center; font: 600 36px/1.3 Fraunces; color: #ffd591; text-shadow: 0 2px 24px #07090f; }
  svg { width: 92px; height: 92px; margin: 0 0 14px -12px; }
  h1 { font: 600 104px/0.95 Fraunces; letter-spacing: -3px; color: #fffaf0; margin: 0 0 30px; }
</style>
<img class="light" src="${data(path.join(PICTURES, 'cloud-small.webp'), 'image/webp')}">
<img class="film" src="${data(path.join(PICTURES, 'cloud.webp'), 'image/webp')}">
<div class="words">${mark}<h1>Magic<br>Fairy Tree</h1><div>${tagline}</div></div>`;

const icon = fs.readFileSync(path.join(ROOT, 'frontend', 'icons', 'icon.svg'), 'utf8');
const TILE = /\s*<rect[^>]*>/;
const mark = icon.replace(TILE, '');
const iconPage = `<style>body { margin: 0 } svg { display: block; width: 100vw; height: 100vh }</style>${icon}`;

/** Makes a PNG picture of an HTML text. */
async function draw(open, html, size, file, how) {
  const source = path.join(work, 'drawn.html');
  fs.writeFileSync(source, `<!doctype html><meta charset="utf-8">${html}`);
  const page = await open(pathToFileURL(source).href, size);
  await page.run('Promise.all([document.fonts.ready, ...[...document.images].map(one => one.decode())]).then(() => null)');
  await page.shot(file, how);
  await page.close();
}

// ------------------------------------------------------------------------------- all together
needHelpers();
const [films, only] = process.argv.slice(2);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-landing-'));
if (films) takeFrom(films);
if (!only) fs.writeFileSync(path.join(LANDING, 'icons', 'mark.svg'), mark);
if (!only) await withChrome(async open => {
  for (const size of [192, 512]) {
    const file = path.join(LANDING, 'icons', `icon-${size}.png`);
    await draw(open, iconPage, { width: size, height: size }, file, { isSeeThrough: true });
  }
  for (const [language, page] of Object.entries(PAGES)) {
    console.log('pictures', language);
    await takePhone(open, language, path.join(PICTURES, `phone.${language}.webp`));
    const drawn = path.join(work, 'share.png');
    await draw(open, sharePage(taglineOf(page)), SHARE, drawn);
    ffmpeg('-i', drawn, '-q:v', '3', path.join(PICTURES, `share.${language}.jpg`));
  }
});
fs.rmSync(work, { recursive: true, force: true });
