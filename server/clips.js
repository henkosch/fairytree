/* The cards' short videos. The page records a show and sends it here, as webm or mp4; ffmpeg
 * turns it into a small mp4 every phone plays, and a still picture for before
 * it loads.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { goLast } from '../player/priority.js';
import { ffmpeg, reading } from '../scan/ffmpeg.js';
import { send } from './http.js';
import { log } from './log.js';

function run(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpeg(), ['-v', 'error', '-y', ...args]);
    if (ff.pid) goLast(ff.pid);
    let err = '';
    ff.stderr.on('data', d => { err += d; });
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve() : reject(new Error(err.trim() || 'ffmpeg ' + code)));
  });
}

/** The clips these shows have: { id: when it was made }, so a new one is not mistaken for the old. */
export function clipsOf(ids, folder) {
  const made = id => fs.statSync(path.join(folder, id + '.mp4'), { throwIfNoEntry: false })?.mtimeMs;
  return Object.fromEntries(ids.map(id => [id, made(id)]).filter(([, at]) => at).map(([id, at]) => [id, Math.round(at)]));
}

/** Takes a clip away: its show is gone, or looks different now. */
export function dropClip(id, folder) {
  if (!/^[\w-]+$/.test(id)) return;
  for (const ending of ['.mp4', '.jpg']) fs.rmSync(path.join(folder, id + ending), { force: true });
}

let busy = Promise.resolve();            // one video at a time: converting is heavy
/** Takes a recorded video and puts ID.mp4 and ID.jpg into the folder. */
export async function saveClip(req, res, id, folder) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-clip-'));
  const raw = path.join(work, 'raw'), video = path.join(work, 'clip.mp4'), still = path.join(work, 'clip.jpg');
  try {
    await pipeline(req, fs.createWriteStream(raw));
    const mine = busy.then(async () => {
      await run([...reading(raw), '-vf', 'fps=30,scale=360:-2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', video]);
      await run(['-ss', '2', ...reading(raw), '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', still]);
    });
    busy = mine.catch(() => {});
    await mine;
    // Only a whole clip takes the place of the one before.
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(video, path.join(folder, id + '.mp4'));
    fs.copyFileSync(still, path.join(folder, id + '.jpg'));
    log('clip', id, Math.round(fs.statSync(video).size / 1024) + ' kB');
    send(res, 200, { ok: true });
  } catch (e) {
    log('clip failed:', id, e.message);
    if (!res.destroyed) send(res, 500, { error: 'could not convert' });
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
