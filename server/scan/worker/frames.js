/* The pictures of a video, one after another, small and grey, by ffmpeg. */
import { spawn } from 'node:child_process';
import { ffmpeg, reading } from '../../lib/ffmpeg.js';

export const FPS = 30;
const LONG_SIDE = 960;       // pixels of the analysed picture

/** What went wrong, as a word the page has a text for. */
export class ScanError extends Error {
  constructor(word, detail = '') {
    super(word + (detail && ': ' + detail));
    this.word = word;
  }
}

/** Goes through the video at FPS: each(k, frame, width, height), a byte for each pixel.
 * The frame is good for that call only, so a long video takes no more memory than
 * a short one. Resolves to how many there were. */
export function play(file, seconds, each) {
  return new Promise((resolve, reject) => {
    const scale = `scale='if(gt(iw,ih),${LONG_SIDE},-2)':'if(gt(iw,ih),-2,${LONG_SIDE})'`;
    const child = spawn(ffmpeg(), [
      '-v', 'error', '-nostdin', '-threads', '2',
      ...reading(file), '-t', String(seconds), '-an',
      '-vf', `fps=${FPS},${scale},format=gray`,
      '-f', 'image2pipe', '-vcodec', 'pgm', 'pipe:1',
    ], { windowsHide: true });
    let count = 0, said = '';
    child.stderr.on('data', text => {
      said = (said + text).slice(-2000);
    });
    child.stdout.on('data', cutter((frame, width, height) => each(count++, frame, width, height)));
    child.on('error', e => reject(new ScanError(e.code === 'ENOENT' ? 'no_ffmpeg' : 'no_video', e.message)));
    // What it could read of a damaged video may well be enough.
    child.on('close', () => (count ? resolve(count) : reject(new ScanError('no_video', said.trim()))));
  });
}

/** Cuts a stream of bytes into frames. Every frame is a PGM picture: "P5\n<width> <height>\n255\n",
 * then a byte for each pixel; and all of them are of the same size. */
function cutter(each) {
  let begun = Buffer.alloc(0);           // until the first head is there
  let picture = null, filled = 0, headLength = 0, width = 0, height = 0;
  return bytes => {
    let chunk = bytes;
    if (!picture) {
      begun = Buffer.concat([begun, chunk]);
      const head = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(begun.subarray(0, 40).toString('latin1'));
      if (!head) return;
      headLength = head[0].length;
      width = Number(head[1]);
      height = Number(head[2]);
      picture = Buffer.alloc(headLength + width * height);
      chunk = begun;
    }
    for (let at = 0; at < chunk.length;) {
      const part = Math.min(chunk.length - at, picture.length - filled);
      chunk.copy(picture, filled, at, at + part);
      at += part;
      filled += part;
      if (filled === picture.length) {
        each(picture.subarray(headLength), width, height);
        filled = 0;
      }
    }
  };
}
