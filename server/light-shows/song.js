/* What the effects of a light show hear: its song, or a silent room. The same ear listens as in a page with a
 * microphone (effects/engine/hearing/page-ear.js), only that it hears the song as it was recorded, and at once.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { goLast } from '../../shared/node/priority.js';
import { openPageEar } from '../../effects/engine/hearing/page-ear.js';
import { ffmpeg } from '../lib/ffmpeg.js';
import { Refused } from '../lib/http.js';
import { Mistake } from './project.js';

const RATE = 44100;
/** A quiet room has breathed for so long when a scene in silence begins: by then it is as it stays. */
export const SILENT_BEFORE_S = 20;
const PIECE = 256;                       // samples: fewer than a piece of sound has, so that none is missed
const WORK_MS = 8;
const pause = () => new Promise(resolve => setTimeout(resolve, 1));

/** What an ear makes of samples that come in pieces, as the pieces of sound of effects/engine/hearing/sound.js. */
async function listen(samplesOf) {
  const ear = openPageEar({ rate: RATE }), pieces = [];
  let heardAt = 0, since = performance.now();
  for await (const samples of samplesOf) {
    for (let from = 0; from < samples.length; from += PIECE) {
      ear.hear(samples.subarray(from, from + PIECE));
      const { piece } = ear;
      if (piece.at > heardAt) pieces.push(piece);
      heardAt = Math.max(heardAt, piece.at);
    }
    if (performance.now() - since < WORK_MS) continue;
    await pause();
    since = performance.now();
  }
  return pieces;
}

function* silence(seconds) {
  const nothing = new Float32Array(16 * PIECE);
  for (let left = seconds * RATE; left > 0; left -= nothing.length) yield nothing;
}
export const hearSilence = seconds => listen(silence(SILENT_BEFORE_S + seconds));

/** Samples in one channel, -1 to 1, however the network of pipes has cut them. */
async function* samplesIn(stream) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    const all = Buffer.concat([rest, chunk]), whole = all.length - all.length % 4;
    // A copy, for numbers have to begin at a multiple of four.
    yield new Float32Array(new Uint8Array(all.subarray(0, whole)).buffer);
    rest = all.subarray(whole);
  }
}
/** The first `seconds` of a song. Only files with sound are read, and nothing they may point at. */
export async function hearSong(file, seconds) {
  const child = spawn(ffmpeg(), [
    '-v', 'error', '-nostdin', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mp3,wav,flac,ogg,mov,mp4,m4a',
    '-t', String(seconds), '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  if (child.pid) goLast(child.pid);
  const over = once(child, 'close').catch(e => {
    throw e.code === 'ENOENT' ? new Refused(501, 'no ffmpeg') : e;
  });
  over.catch(() => {});                  // it is asked below
  const pieces = await listen(samplesIn(child.stdout));
  const [code] = await over;
  if (code !== 0 || !pieces.length) throw new Mistake('music', 'nobody can read this file as sound');
  return pieces;
}
