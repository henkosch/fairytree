/* Films in a light show, from the file to the LEDs, by ffmpeg: which LED gets which place of the picture, which picture
 * comes when, and what is said about a file that is no good. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { drawLightShow } from '../player/drawing/light-show.js';
import { ffmpeg } from '../server/lib/ffmpeg.js';
import { openPresence } from '../server/lib/presence.js';
import { filmColoursOf } from '../server/light-shows/films.js';
import { finishedPictures } from '../server/light-shows/finished.js';
import { openLightShows } from '../server/light-shows/light-shows.js';
import { readProject } from '../server/light-shows/project.js';
import { find } from '../server/shows/catalogue.js';
import { pause } from './help/wait.js';

const HOW = { timeout: 60000, skip: !!spawnSync(ffmpeg(), ['-version']).error && 'there is no ffmpeg here (FFMPEG names its place)' };
const FOLDER = fs.mkdtempSync(path.join(os.tmpdir(), 'light-show-films-'));
after(() => fs.rmSync(FOLDER, { recursive: true, force: true }));

/** Makes a file in the folder of the show. */
function make(name, ...args) {
  const { status, stderr } = spawnSync(ffmpeg(), ['-v', 'error', '-y', ...args, path.join(FOLDER, name)]);
  assert.equal(status, 0, `${stderr}`);
}
/** Films out of raw r, g, b: `colourAt(x, y, number)` for each pixel of each picture. */
function makeFilm(name, { width = 64, height = 96, fps = 30, count = 1, how = ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] }, colourAt) {
  const raw = Buffer.from(Array.from({ length: width * height * count }, (_, i) =>
    colourAt(i % width, Math.floor(i / width) % height, Math.floor(i / (width * height)))).flat());
  const file = path.join(FOLDER, 'raw');
  fs.writeFileSync(file, raw);
  make(name, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-framerate', `${fps}`, '-i', file, ...how);
}

/** A place on a tree of height 1, so many degrees to the right of its front for whoever stands before it. The page looks
 * at the tree from 45 degrees between x and y (docs/contracts/layout.md), and there more degrees are further right. */
function at(right, height) {
  const angle = (45 + right) * Math.PI / 180;
  return [Math.cos(angle), Math.sin(angle), height];
}
const treeOf = (...points) => ({ trunk: [0, 0], strings: [{ points }] });
/** The colours on that layout: for each picture of the scene those of its LEDs. */
async function seen(film, layout, { seconds = 1 / 30, second = 0 } = {}) {
  const [rgb] = await filmColoursOf({ seconds, scenes: [{ film, at: 0, melt_s: 0, second }] }, { folder: FOLDER, layout, goOn() {} });
  const bytes = [...Buffer.from(rgb, 'base64')], leds = layout.strings[0].points.length;
  const colours = Array.from({ length: bytes.length / 3 }, (_, i) => bytes.slice(3 * i, 3 * i + 3));
  return Array.from({ length: colours.length / leds }, (_, k) => colours.slice(k * leds, (k + 1) * leds));
}

const [WHITE, RED, GREEN, BLUE, BLACK] = [[255, 255, 255], [255, 0, 0], [0, 255, 0], [0, 0, 255], [0, 0, 0]];
/** White in the middle, red at the left edge, blue at the right one, and a green strip over all of it at the top. */
function marks(x, y) {
  if (y < 12) return GREEN;
  if (x >= 28 && x < 36) return WHITE;
  if (x < 8) return RED;
  return x >= 56 ? BLUE : BLACK;
}

test('the middle of a film faces the room, its first row is the top, and its edges meet at the back', HOW, async () => {
  makeFilm('marks.mkv', {}, marks);
  const layout = treeOf(at(0, 0), at(0, 0.5), at(90, 0.5), at(-90, 0.5), at(170, 0.5), at(-170, 0.5), at(180, 0.5), at(0, 1), at(120, 1));
  const [[...colours]] = await seen('marks.mkv', layout), [back] = colours.splice(6, 1);
  assert.deepEqual(colours, [WHITE, WHITE, BLACK, BLACK, BLUE, RED, GREEN, GREEN]);
  assert.deepEqual(back, [128, 0, 128], 'half and half');
});

test('any size will do, and a larger film is averaged', HOW, async () => {
  const layout = treeOf(at(0, 0), at(0, 0.5), at(90, 0.5), at(170, 0.5), at(-170, 0.5), at(0, 1));
  makeFilm('marks.mkv', {}, marks);
  makeFilm('large.mkv', { width: 256, height: 192 }, (x, y) => marks(x / 4, y / 2));
  assert.deepEqual(await seen('large.mkv', layout), await seen('marks.mkv', layout));
  makeFilm('fine.mkv', { width: 256, height: 192 }, (x, y) => ((x + y) % 2 ? WHITE : BLACK));
  for (const colour of (await seen('fine.mkv', layout)).flat(2)) assert.ok(Math.abs(colour - 128) <= 1, `${colour}`);
  // One pixel for each side of the tree.
  makeFilm('small.mkv', { width: 4, height: 2 }, x => [RED, GREEN, BLUE, WHITE][x]);
  assert.deepEqual(await seen('small.mkv', treeOf(at(-135, 0), at(-45, 1), at(45, 0.5), at(135, 0.3))), [[RED, GREEN, BLUE, WHITE]]);
});

/** Each picture has its number as its colour. */
const numbered = (x, y, number) => [number, number, number];
const numbersIn = pictures => pictures.map(([[number]]) => number);
test('30 pictures a second, whatever the film has, from the second on that is wanted', HOW, async () => {
  const layout = treeOf(at(0, 0), at(0, 1)), small = { width: 8, height: 8 };
  makeFilm('30.mkv', { ...small, count: 60 }, numbered);
  assert.deepEqual(numbersIn(await seen('30.mkv', layout, { seconds: 0.5 })).slice(0, 15), Array.from({ length: 15 }, (_, k) => k));
  assert.deepEqual(numbersIn(await seen('30.mkv', layout, { seconds: 9, second: 1.7 })), [51, 52, 53, 54, 55, 56, 57, 58, 59]);
  makeFilm('60.mkv', { ...small, fps: 60, count: 60 }, numbered);
  const fast = numbersIn(await seen('60.mkv', layout, { seconds: 9 }));
  assert.ok(Math.abs(fast.length - 30) <= 1, `${fast.length}`);
  fast.forEach((number, k) => assert.ok(Math.abs(number - 2 * k) <= 1, `${number} at ${k}`));
  makeFilm('10.mkv', { ...small, fps: 10, count: 10 }, numbered);
  const slow = numbersIn(await seen('10.mkv', layout, { seconds: 9 }));
  slow.forEach((number, k) => assert.ok(Math.abs(number - k / 3) <= 1, `${number} at ${k}`));
  assert.ok(slow.length >= 28 && slow.length <= 31, `${slow.length}`);
});

test('a video of a phone or a browser, a gif and a single picture will do, too', HOW, async () => {
  const layout = treeOf(at(0, 0), at(0, 1)), orange = () => [250, 120, 10];
  const kinds = [
    ['a.mp4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'], ['a.webm', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p'], ['a.gif'], ['a.png'], ['a.jpg'],
  ];
  for (const [name, ...how] of kinds) {
    makeFilm(name, { how }, orange);
    for (const [r, g, b] of (await seen(name, layout, { seconds: 1 })).flat()) {
      assert.ok(Math.abs(r - 250) + Math.abs(g - 120) + Math.abs(b - 10) < 25, `${name}: ${[r, g, b]}`);
    }
  }
});

const read = (...scenes) => readProject(JSON.stringify({ seconds: 3, scenes }), { id: 'films', find, codeOf: () => null });
const layout = treeOf(...Array.from({ length: 30 }, (_, i) => at(47 * i, i / 29)));
const how = { folder: FOLDER, treeId: '1', layout, version: '1', draw: drawLightShow };
const isMistake = place => ({ message, more }) => {
  assert.deepEqual([message, more.place], ['mistake', place], more.what);
  return true;
};
test('a file that is no good is a mistake with its place', HOW, async () => {
  fs.writeFileSync(path.join(FOLDER, 'text.mkv'), 'no film at all');
  // This one only names another file.
  makeFilm('good.mkv', {}, marks);
  fs.writeFileSync(path.join(FOLDER, 'list.mkv'), "ffconcat version 1.0\nfile 'good.mkv'\n");
  make('sound.mkv', '-f', 'lavfi', '-i', 'sine=duration=1');
  make('huge.png', '-f', 'lavfi', '-i', 'color=red:size=4000x2400', '-frames:v', '1');
  fs.mkdirSync(path.join(FOLDER, 'folder.mkv'), { recursive: true });
  for (const film of ['text.mkv', 'list.mkv', 'sound.mkv', 'huge.png', 'folder.mkv', 'missing.mkv']) {
    const project = read({ at: 0, effect: 'sea' }, { at: 1, film });
    await assert.rejects(finishedPictures(project, how), isMistake('scenes[1].film'), film);
  }
  await assert.rejects(finishedPictures(read({ at: 0, film: 'good.mkv', second: 5 }), how), isMistake('scenes[0].second'));
});

test('the same files give the same bytes, another film other ones, and one that flashes is found out', HOW, async () => {
  const made = [], project = read({ at: 0, film: 'show.mkv' }, { at: 1, melt_s: 0.5, effect: 'aurora', second: 20 }, { at: 2, film: 'show.mkv' });
  const again = () => finishedPictures(project, { ...how, making: () => made.push('new') });
  makeFilm('show.mkv', { count: 60 }, () => [90, 10, 10]);
  const one = await again();
  assert.equal(one.flashes_at, null);
  assert.deepEqual([...one.rgb.subarray(0, 3)], [90, 10, 10]);
  assert.ok((await again()).rgb.equals(one.rgb));
  assert.equal(made.length, 1);
  fs.rmSync(path.join(FOLDER, 'finished'), { recursive: true });
  assert.ok((await again()).rgb.equals(one.rgb));
  makeFilm('show.mkv', { count: 60 }, (x, y, number) => (number % 6 < 3 ? WHITE : BLACK));
  assert.ok((await again()).flashes_at < 1);
  assert.equal(made.length, 3);
});

/** A home with a show that is one film, large enough that reading it takes seconds. `draws` counts how often its pictures
 * were drawn. */
function openHome() {
  const shows = path.join(FOLDER, 'shows', 'large'), seconds = 60, drawn = { times: 0 };
  fs.mkdirSync(shows, { recursive: true });
  make('large.mkv', '-f', 'lavfi', '-i', `testsrc2=s=1920x1080:r=30:d=${seconds}`, '-c:v', 'libx264', '-preset', 'ultrafast');
  fs.renameSync(path.join(FOLDER, 'large.mkv'), path.join(shows, 'large.mkv'));
  fs.writeFileSync(path.join(shows, 'show.json'), JSON.stringify({ seconds, scenes: [{ at: 0, film: 'large.mkv' }] }));
  const leds = [30], count = 30 * seconds, rgb = Buffer.alloc(3 * leds[0] * count).toString('base64');
  const home = openLightShows({
    store: { pathOf: name => path.join(FOLDER, name) }, version: '1', plays: true, find, codeOf: () => null, mayFlash: () => true,
    presence: openPresence(),
    async draw() {
      drawn.times++;
      return { leds, count, rgb, flashes_at: null };
    },
  });
  const lightShow = { reserve: () => true, end() {}, inStep: moment => moment, soonest: () => 0, begin() {} };
  return { home, drawn, trees: [{ id: '1', layout: () => layout, lightShow }] };
}
test('stopped and played again while the film is being read: it plays, and for nobody it is not read on', { ...HOW, timeout: 120000 }, async () => {
  const { home, drawn, trees } = openHome(), read_ms = 500;
  const first = home.play({ id: 'large', trees }), isGivenUp = assert.rejects(first, { status: 409 });
  await pause(read_ms);
  home.stop();
  const second = home.play({ id: 'large', trees }), isGivenUpNext = assert.rejects(second, { status: 409 });
  await pause(read_ms);
  home.stop();
  const stopped = performance.now();
  await Promise.all([isGivenUp, isGivenUpNext]);
  const givingUp_ms = performance.now() - stopped;
  assert.equal(drawn.times, 0);

  const third = home.play({ id: 'large', trees }), isGivenUpToo = assert.rejects(third, { status: 409 });
  await pause(read_ms);
  home.stop();
  const again = performance.now();
  await home.play({ id: 'large', trees });
  await isGivenUpToo;
  const reading_ms = performance.now() - again;
  assert.ok(givingUp_ms < reading_ms / 2, `for nobody it was read for ${givingUp_ms} ms more, and to its end that takes ${reading_ms} ms`);
  assert.deepEqual([drawn.times, home.on(trees[0]).phase], [1, 'playing']);
  home.close();
});

test('without ffmpeg it says so, and whoever is not waited for any more stops reading', HOW, async t => {
  makeFilm('good.mkv', { count: 60 }, marks);
  const project = read({ at: 0, film: 'good.mkv' }), other = { ...how, treeId: '2' };
  let asked = 0;
  await assert.rejects(filmColoursOf(project, { ...other, goOn: () => {
    if (++asked === 3) throw new Error('nobody waits');
  } }), /nobody waits/);
  assert.equal(asked, 3);
  const { FFMPEG = null } = process.env;
  t.after(() => {
    if (FFMPEG === null) delete process.env.FFMPEG;
    else process.env.FFMPEG = FFMPEG;
  });
  process.env.FFMPEG = path.join(FOLDER, 'no-such-program');
  await assert.rejects(finishedPictures(project, other), { status: 501, message: 'no ffmpeg' });
});
