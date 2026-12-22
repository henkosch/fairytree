/* The gallery's short videos. The simulator records an effect and sends it
 * here; ffmpeg turns it into a small mp4 every phone plays, and a still
 * picture for before it loads.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { send } from './http.js';
import { log } from './log.js';

const CLIPS = path.join(import.meta.dirname, '..', 'web', 'clips');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn(FFMPEG, ['-v', 'error', '-y', ...args]);
    let err = '';
    ff.stderr.on('data', d => { err += d; });
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve() : reject(new Error(err.trim() || 'ffmpeg ' + code)));
  });
}
export function saveClip(req, res, id) {
  fs.mkdirSync(CLIPS, { recursive: true });
  const raw = path.join(os.tmpdir(), 'treefx-clip-' + id + '.webm');
  const out = fs.createWriteStream(raw);
  let size = 0;
  req.on('data', d => { size += d.length; if (size > 50e6) req.destroy(); });
  req.pipe(out);
  out.on('error', e => { log('clip not saved:', e.message); send(res, 500, { error: 'could not save' }); });
  out.on('finish', async () => {
    try {
      await ffmpeg(['-i', raw, '-vf', 'fps=30,scale=360:-2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', path.join(CLIPS, id + '.mp4')]);
      await ffmpeg(['-ss', '2', '-i', raw, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', path.join(CLIPS, id + '.jpg')]);
      log('clip', id, Math.round(fs.statSync(path.join(CLIPS, id + '.mp4')).size / 1024) + ' kB');
      send(res, 200, { ok: true });
    } catch (e) {
      log('clip failed:', id, e.message);
      send(res, 500, { error: 'could not convert' });
    } finally { fs.rm(raw, () => {}); }
  });
}
