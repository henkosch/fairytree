/* The cards' short videos. The page records a show and sends it here, as webm or mp4; ffmpeg
 * turns it into a small mp4 every phone plays, and a still picture for before
 * it loads.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { goLast } from '../common/priority.js';
import { ffmpeg as program, reading } from '../scan/ffmpeg.js';
import { send } from './http.js';
import { log } from '../common/log.js';

const LONGEST_S = 20, LONGEST_MS = 180000;      // of a video, and of one step of the work on it

/** Runs ffmpeg until it is done, takes too long, or `signal` ends it. */
function ffmpeg(args, signal) {
  return new Promise((resolve, reject) => {
    const ff = spawn(program(), ['-v', 'error', '-nostdin', '-y', ...args], { signal, timeout: LONGEST_MS, killSignal: 'SIGKILL' });
    if (ff.pid) goLast(ff.pid);
    let err = '';
    ff.stderr.on('data', d => { err = (err + d).slice(-500); });
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve() : reject(new Error(err.trim() || (code === null ? 'took too long' : 'ffmpeg ' + code))));
  });
}

/** The clips these shows have: { id: when it was made }, so a new one is not mistaken for the old. */
export function clipsOf(ids, folder) {
  const made = id => fs.statSync(path.join(folder, id + '.mp4'), { throwIfNoEntry: false })?.mtimeMs;
  return Object.fromEntries(ids.map(id => [id, made(id)]).filter(([, at]) => at).map(([id, at]) => [id, Math.round(at)]));
}

/** What a file is by its first bytes, whatever it calls itself. ffmpeg is told,
 * so it never goes looking for one of the many kinds that lead somewhere else. */
function kindOf(file) {
  const first = Buffer.alloc(8), fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, first, 0, 8, 0); } finally { fs.closeSync(fd); }
  if (first.readUInt32BE(0) === 0x1a45dfa3) return 'matroska';       // webm is a kind of it
  return first.toString('latin1', 4, 8) === 'ftyp' ? 'mp4' : null;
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
  // Nobody waits for it any more: the next one gets its turn.
  const gone = new AbortController();
  res.on('close', () => { if (!res.writableEnded) gone.abort(); });
  try {
    await pipeline(req, fs.createWriteStream(raw));
    const kind = kindOf(raw);
    if (!kind) return send(res, 415, { error: 'send a webm or mp4 video' });
    // A small file can claim to last for days, so only its beginning is read.
    const from = ['-f', kind, '-t', String(LONGEST_S), ...reading(raw)];
    const mine = busy.then(async () => {
      gone.signal.throwIfAborted();
      await ffmpeg([...from, '-vf', 'fps=30,scale=360:-2', '-t', String(LONGEST_S), '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', video], gone.signal);
      await ffmpeg([...from, '-ss', '2', '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', still], gone.signal);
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
    if (res.destroyed) return;
    if (e.code === 'ENOENT' && e.syscall?.startsWith('spawn')) send(res, 501, { error: 'no ffmpeg' }); else send(res, 500, { error: 'could not convert' });
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
