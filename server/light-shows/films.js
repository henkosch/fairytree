/* The films of a light show: pictures that somebody made, wrapped round the tree. The width of a film goes once round it,
 * its middle faces the room, its first row is the top of the tree and its last one the foot. Each LED gets the colour at
 * its place, the numbers of the film as they are, like the colours an effect gives.
 *
 * So a film does not know what tree it comes to, and the same file gives the same colours on the same tree. The player gets
 * these only: 18 KB of a picture become three bytes for each LED here, one after the other, however long the film is.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { placesOf } from '../../effects/engine/draw.js';
import { TAU, clamp, mod } from '../../shared/math/math.js';
import { goLast } from '../../shared/node/priority.js';
import { FRONT } from '../../shared/trees/marked.js';
import { ffmpeg, readingFilm } from '../lib/ffmpeg.js';
import { Refused } from '../lib/http.js';
import { Mistake } from './project.js';

const FPS = 30;
/** Every film is brought to this size first, in pixels: finer than the LEDs of any usual tree hang. */
const WIDTH = 64, HEIGHT = 96, PICTURE = 3 * WIDTH * HEIGHT;
/** Large ones are averaged. The pixels of small ones become blocks first, or their left and right edge would not meet. */
const RESIZED = `scale='max(iw,${WIDTH})':'max(ih,${HEIGHT})':flags=neighbor,` +
  `scale=${WIDTH}:${HEIGHT}:flags=area+accurate_rnd+full_chroma_int+bitexact,format=rgb24`;
const LARGEST_MB = 500;
const LONGEST_MS = 180000;               // for reading one film: a file can ask for more work than it looks

/** The films of a project, as [{ film, file, stamp }], if they can be there: whether they are films is not known yet.
 * `stamp` is another one whenever the file is another one. */
async function filesOf({ scenes }, folder) {
  const files = new Map();
  for (const [i, { film }] of scenes.entries()) {
    if (!film || files.has(film)) continue;
    const file = path.join(folder, film), about = await fs.stat(file).catch(() => null), place = `scenes[${i}].film`;
    if (!about?.isFile()) throw new Mistake(place, `there is no file ${JSON.stringify(film)} beside show.json`);
    if (about.size > 1e6 * LARGEST_MB) throw new Mistake(place, `this file is larger than ${LARGEST_MB} MB`);
    files.set(film, { film, file, stamp: `${about.size}-${about.mtimeMs}` });
  }
  return [...files.values()];
}
/** Which files they are now: { name: stamp }. */
export const filmStampsOf = async (project, folder) =>
  Object.fromEntries((await filesOf(project, folder)).map(({ film, stamp }) => [film, stamp]));
/** By their files: { stamp, hash }. Reading a large one takes seconds, and its hash is needed whenever somebody plays the
 * show. The hash itself goes by what is in the file: a copy of the folder has other times, and its pictures are still good. */
const known = new Map();
async function hashOfFile({ file, stamp }) {
  if (known.get(file)?.stamp === stamp) return known.get(file).hash;
  const reading = createHash('sha256');
  for await (const chunk of createReadStream(file)) reading.update(chunk);
  const hash = reading.digest('hex');
  known.set(file, { stamp, hash });
  return hash;
}
/** One word for all that is in them, and for how they are read. */
export async function hashOfFilms(project, folder) {
  const all = createHash('sha256').update(RESIZED);
  for (const one of await filesOf(project, folder)) all.update(await hashOfFile(one));
  return all.digest('hex');
}

/** Where the LEDs of a layout find their colour in a picture: for each the four pixels around its place, by their first
 * byte, and how much of each. Left and right of a picture meet at the back of the tree. */
function wrapOf(layout) {
  return placesOf(layout).flat().map(({ height, angle }) => {
    const across = mod((angle - FRONT) / TAU + 0.5, 1) * WIDTH - 0.5;
    const down = clamp((1 - height) * HEIGHT - 0.5, 0, HEIGHT - 1);
    const left = Math.floor(across), above = Math.min(HEIGHT - 2, Math.floor(down));
    const x = across - left, y = down - above;
    const at = (column, row) => 3 * (row * WIDTH + mod(column, WIDTH));
    return {
      from: [at(left, above), at(left + 1, above), at(left, above + 1), at(left + 1, above + 1)],
      share: [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y],
    };
  });
}
function colourLeds(rgb, wrap, picture) {
  wrap.forEach(({ from, share }, led) => {
    for (let i = 0; i < 3; i++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += share[k] * picture[from[k] + i];
      rgb[3 * led + i] = Math.round(sum);
    }
  });
}

/** The pictures in what ffmpeg gives, one after the other. Each is good until the next one is asked for. */
async function* picturesIn(stream) {
  const picture = Buffer.alloc(PICTURE);
  let filled = 0;
  for await (const chunk of stream) {
    for (let at = 0; at < chunk.length;) {
      const part = Math.min(chunk.length - at, PICTURE - filled);
      chunk.copy(picture, filled, at, at + part);
      at += part;
      filled += part;
      if (filled < PICTURE) continue;
      yield picture;
      filled = 0;
    }
  }
}
/** The colours of the LEDs in `count` pictures of a film from number `first` on, or in fewer if it is over before: 30 for
 * a second, whatever it has itself. `goOn()` throws if nobody wants them any more. */
async function coloursIn(file, { first, count, wrap, goOn, scene }) {
  const child = spawn(ffmpeg(), [
    '-v', 'error', '-nostdin', '-threads', '2', ...readingFilm(file), '-map', '0:v:0',
    // Pictures are counted, not looked for by their time: so it is always the same one.
    '-vf', `fps=${FPS}:start_time=0,trim=start_frame=${first},setpts=N/${FPS}/TB,${RESIZED}`,
    // Said once more: after setpts nothing knows of 30 a second, and ffmpeg would leave some out.
    '-r', String(FPS), '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, signal: AbortSignal.timeout(LONGEST_MS), killSignal: 'SIGKILL' });
  if (child.pid) goLast(child.pid);
  const over = once(child, 'close').catch(e => {
    if (e.code === 'ENOENT') throw new Refused(501, 'no ffmpeg');
    if (e.name !== 'AbortError') throw e;
    throw new Mistake(`${scene}.film`, `reading this film takes longer than ${LONGEST_MS / 1000} seconds`);
  });
  over.catch(() => {});                  // it is asked below
  const size = 3 * wrap.length, rgb = Buffer.alloc(size * count);
  let seen = 0;
  try {
    for await (const picture of picturesIn(child.stdout)) {
      goOn();
      if (seen < count) colourLeds(rgb.subarray(size * seen, size * ++seen), wrap, picture);
    }
  } catch (e) {
    child.kill('SIGKILL');
    throw e;
  }
  const [code] = await over;
  if (code !== 0) {
    throw new Mistake(`${scene}.film`, 'nobody can read this file as a film: mkv, webm, mp4, mov, avi or gif, of 3840 x 2160 pixels at most');
  }
  if (!seen) throw new Mistake(`${scene}.second`, 'the film is over before that');
  return rgb.subarray(0, size * seen);
}

/** For each scene of a project the colours of its film on this layout, r, g, b of each LED, picture after picture, in
 * base64; null for a scene without one. */
export async function filmColoursOf({ scenes, seconds }, { folder, layout, goOn }) {
  if (!scenes.some(({ film }) => film)) return scenes.map(() => null);
  const wrap = wrapOf(layout), colours = [];
  for (const [i, { film, at, second }] of scenes.entries()) {
    const next = scenes[i + 1] ?? { at: seconds, melt_s: 0 }, lasts_s = Math.min(seconds, next.at + next.melt_s) - at;
    const rgb = film && await coloursIn(path.join(folder, film), {
      first: Math.round(second * FPS), count: Math.ceil(lasts_s * FPS) + 1, wrap, goOn, scene: `scenes[${i}]`,
    });
    colours.push(rgb && rgb.toString('base64'));
  }
  return colours;
}
