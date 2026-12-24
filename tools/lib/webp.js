/* Puts pictures together to one that moves, as a WebP file.
 *
 * ffmpeg could do it in one go, with the library of WebP, but that leaves places as they are that have changed
 * only a little since the picture before (QualityToMaxDiff in libwebp, src/mux/anim_encode.c). On a dark, soft
 * background this piles up to blocks and bands that one can see. So here ffmpeg makes each picture by itself, and
 * what may stay is measured from the picture in which the place was drawn.
 *
 * The file format: developers.google.com/speed/webp/docs/riff_container
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG } from './chrome.js';

/** ffmpeg with these arguments, and what it wrote if the output is '-'. */
export function ffmpeg(...args) {
  const { status, stdout, stderr } = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { maxBuffer: 2 ** 31 });
  if (status !== 0) throw new Error(String(stderr));
  return stdout;
}

// ------------------------------------------------------------------ what has changed
const BLOCK = 16; // pixels: the codec works in such squares, so nothing of one is seen in the next
/** A block may stay as it was drawn if no pixel is further off than this, and all of them together no more than that. */
const PIXEL_OFF = 6;
const BLOCK_OFF = 1;
/** With less between its darkest and its brightest a block has no detail. */
const DETAIL = 24;

/** The blocks of a picture with 3 bytes a pixel, each as the places of its pixels in it. */
function blocksOf(width, height) {
  const blocks = [];
  for (let top = 0; top < height; top += BLOCK) {
    for (let left = 0; left < width; left += BLOCK) {
      const places = [];
      for (let y = top; y < Math.min(height, top + BLOCK); y++) {
        for (let x = left; x < Math.min(width, left + BLOCK); x++) places.push(3 * (y * width + x));
      }
      blocks.push(places);
    }
  }
  return blocks;
}
/** The average of a block, by colour. */
function averageOf(picture, places) {
  const sums = [0, 0, 0];
  for (const at of places) for (let c = 0; c < 3; c++) sums[c] += picture[at + c];
  return sums.map(sum => sum / places.length);
}
function mayStay(picture, drawn, places) {
  for (const at of places) {
    for (let c = 0; c < 3; c++) if (Math.abs(picture[at + c] - drawn[at + c]) > PIXEL_OFF) return false;
  }
  const before = averageOf(drawn, places);
  return averageOf(picture, places).every((now, c) => Math.abs(now - before[c]) <= BLOCK_OFF);
}
function isPlain(picture, places) {
  let least = 255, most = 0;
  for (const at of places) {
    least = Math.min(least, picture[at], picture[at + 1], picture[at + 2]);
    most = Math.max(most, picture[at], picture[at + 1], picture[at + 2]);
  }
  return most - least < DETAIL;
}

/** Looks through the pictures in their order. For each: { colours, shape }, what is to be drawn, and an RGBA picture
 * that is see-through where the one before stays. */
function openChanges({ width, height }) {
  const blocks = blocksOf(width, height);
  let drawn = null; // each block as it was when it was drawn
  return picture => {
    const colours = Buffer.from(picture);
    const shape = Buffer.alloc((colours.length / 3) * 4);
    const isFirst = !drawn;
    drawn ??= Buffer.from(picture);
    for (const places of blocks) {
      if (isFirst || !mayStay(picture, drawn, places)) {
        for (const at of places) {
          picture.copy(drawn, at, at, at + 3);
          shape[(at / 3) * 4 + 3] = 255;
        }
      } else {
        // Nobody sees this, but the codec smooths over the edges of the blocks. So it fits to what is beside it, at
        // the price of a block without detail.
        const plain = isPlain(drawn, places) ? null : averageOf(drawn, places);
        for (const at of places) for (let c = 0; c < 3; c++) colours[at + c] = plain?.[c] ?? drawn[at + c];
      }
    }
    return { colours, shape };
  };
}

// ------------------------------------------------------------------- the parts of a file
/** Three bytes, the lowest first. */
const three = number => Buffer.from([number, number >> 8, number >> 16].map(byte => byte & 255));
function chunk(name, ...content) {
  const bytes = Buffer.concat(content);
  const head = Buffer.alloc(8);
  head.write(name, 'latin1');
  head.writeUInt32LE(bytes.length, 4);
  return Buffer.concat([head, bytes, Buffer.alloc(bytes.length % 2)]);
}
/** The chunks with these names, whole, from a file with one picture. */
function chunksIn(file, names) {
  const bytes = fs.readFileSync(file);
  const found = [];
  for (let at = 12; at < bytes.length; ) {
    const length = bytes.readUInt32LE(at + 4);
    const end = at + 8 + length + (length % 2);
    if (names.includes(bytes.toString('latin1', at, at + 4))) found.push(bytes.subarray(at, end));
    at = end;
  }
  return Buffer.concat(found);
}
const PICTURE = ['VP8 ', 'VP8L'];
const SHAPE = ['ALPH'];
const HAS_SHAPES_AND_MOVES = 0x12;

/** `pictures` gives each as a Buffer of r, g, b for every pixel, in the folder `work` there is room for files.
 * `quality` is 0 to 100; with `isFirstExact` the first picture is as it was given, and with it all that never
 * changes. */
export function writeMoving(file, pictures, { width, height, fps, quality, isFirstExact = false, work }) {
  const size = ['-s', `${width}x${height}`, '-framerate', String(fps)];
  const place = name => path.join(work, name);
  const colours = fs.openSync(place('colours.raw'), 'w');
  const shapes = fs.openSync(place('shapes.raw'), 'w');
  const changesIn = openChanges({ width, height });
  let count = 0;
  for (const picture of pictures) {
    const changes = changesIn(picture);
    fs.writeSync(colours, changes.colours);
    fs.writeSync(shapes, changes.shape);
    count++;
  }
  fs.closeSync(colours);
  fs.closeSync(shapes);

  const asWebp = ['-pix_fmt', 'bgra', '-c:v', 'libwebp', '-compression_level', '4', '-f', 'image2'];
  const given = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', ...size, '-i', place('colours.raw')];
  ffmpeg(...given, ...asWebp, '-q:v', String(quality), place('colours%03d.webp'));
  if (isFirstExact) ffmpeg(...given, '-frames:v', '1', ...asWebp, '-lossless', '1', place('colours001.webp'));
  const givenShapes = ['-f', 'rawvideo', '-pix_fmt', 'rgba', ...size, '-i', place('shapes.raw')];
  ffmpeg(...givenShapes, ...asWebp, place('shapes%03d.webp'));

  const whole = [three(0), three(0), three(width - 1), three(height - 1)];
  const frames = Array.from({ length: count }, (_, i) => {
    const number = String(i + 1).padStart(3, '0');
    // Whole milliseconds, and together as long as they should be.
    const lasts_ms = Math.round((1000 * (i + 1)) / fps) - Math.round((1000 * i) / fps);
    const drawn = [chunksIn(place(`shapes${number}.webp`), SHAPE), chunksIn(place(`colours${number}.webp`), PICTURE)];
    return chunk('ANMF', ...whole, three(lasts_ms), Buffer.alloc(1), ...drawn);
  });
  const about = chunk('VP8X', Buffer.from([HAS_SHAPES_AND_MOVES, 0, 0, 0]), three(width - 1), three(height - 1));
  const forEver = chunk('ANIM', Buffer.alloc(6)); // on nothing, and as often as somebody looks
  fs.writeFileSync(file, chunk('RIFF', Buffer.from('WEBP'), about, forEver, ...frames));
}
