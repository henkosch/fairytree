/* The cards' short videos. The page records a show and sends it here, as webm or mp4; ffmpeg
 * turns it into a small mp4 every phone plays, and a still picture for before
 * it loads.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { goLast } from '../../shared/node/priority.js';
import { ffmpeg as program, reading } from '../lib/ffmpeg.js';
import { isHeld, patiently } from '../storage/atomic-files.js';
import { Refused } from '../lib/http.js';
import { log } from '../../shared/node/log.js';

const LONGEST_S = 20;                    // of a clip: what comes after is left out
const LONGEST_MS = 180000;               // for one step of the work on it
const WIDTH = 360;                       // pixels
const STILL_AT_S = 2;                    // the picture is from here
const MOST_AT_A_TIME = 3;                // videos that arrive or wait for their turn, each a file of its own meanwhile
const SPARE = 50e6;                      // bytes to leave free where they arrive; on a small computer that may be its memory
const isName = id => /^[\w-]+$/.test(id);

/** Runs ffmpeg until it is done, takes too long, or `signal` ends it. */
function ffmpeg(args, signal) {
  return new Promise((resolve, reject) => {
    const options = { signal, timeout: LONGEST_MS, killSignal: 'SIGKILL' };
    const child = spawn(program(), ['-v', 'error', '-nostdin', '-y', ...args], options);
    if (child.pid) goLast(child.pid);
    let said = '';
    child.stderr.on('data', text => {
      said = (said + text).slice(-500);
    });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(said.trim() || (code === null ? 'took too long' : 'ffmpeg ' + code)));
    });
  });
}

/** The clips these shows have: { id: when it was made }, so a new one is not mistaken for the old. */
export function clipsOf(ids, folder) {
  const made = id => fs.statSync(path.join(folder, id + '.mp4'), { throwIfNoEntry: false })?.mtimeMs ?? 0;
  return Object.fromEntries(ids.map(id => [id, Math.round(made(id))]).filter(([, at]) => at > 0));
}

/** What a file is by its first bytes, whatever it calls itself. ffmpeg is told,
 * so it never goes looking for one of the many kinds that lead somewhere else. */
function kindOf(file) {
  const first = Buffer.alloc(8), opened = fs.openSync(file, 'r');
  try {
    fs.readSync(opened, first, 0, 8, 0);
  } finally {
    fs.closeSync(opened);
  }
  if (first.readUInt32BE(0) === 0x1a45dfa3) return 'matroska';       // webm is a kind of it
  return first.toString('latin1', 4, 8) === 'ftyp' ? 'mp4' : null;
}

// What a browser is just reading can neither be replaced nor always be deleted on Windows. But it can get another name:
// then its place is free, and it is deleted when nobody reads it any more.
const NEW = '.new', OLD = '.old';
/** Frees the place of a file. One from before may still be read, too, so each gets a name of its own. */
function putAside(place) {
  const aside = `${place}.${randomUUID()}${OLD}`;
  patiently(() => fs.renameSync(place, aside));
}
/** Deletes what is not needed any more: files that were put aside, and halves from before a power cut. What cannot be
 * deleted now stays until the next clip or the next start. */
export function sweepClips(folder) {
  let names = [];
  try {
    names = fs.readdirSync(folder);
  } catch (e) { /* there is none, or somebody holds it */ }
  for (const name of names.filter(one => one.endsWith(OLD) || one.endsWith(NEW))) {
    try {
      fs.rmSync(path.join(folder, name), { force: true });
    } catch (e) { /* somebody still reads it */ }
  }
}
/** Takes a clip away: its show is gone, or looks different now. */
export function dropClip(id, folder) {
  if (!isName(id)) return;
  const places = ['.mp4', '.jpg'].map(ending => path.join(folder, id + ending));
  try {
    places.filter(place => fs.existsSync(place)).forEach(putAside);
  } catch (e) {
    // The show itself has changed already, and that is what counts.
    log('clip', id, 'cannot be taken away:', e.message);
  }
  sweepClips(folder);
}

function takePlace(beside, place) {
  try {
    fs.renameSync(beside, place);
  } catch (e) {
    if (!isHeld(e)) throw e;
    putAside(place);
    fs.renameSync(beside, place);
  }
}
/** So that after a power cut there is not a name without its film. */
function copyToDisk(from, to) {
  fs.copyFileSync(from, to);
  const copy = fs.openSync(to, 'r+');
  try {
    fs.fsyncSync(copy);
  } finally {
    fs.closeSync(copy);
  }
}
/** Puts a clip that was made into the folder. The one before may just be on its way to a browser, and the disk may be
 * full: so both files are copied beside it first, and only when they are whole they take its place. */
export function keepClip({ video, still }, id, folder) {
  const files = [[video, '.mp4'], [still, '.jpg']].map(([made, ending]) => {
    const place = path.join(folder, id + ending);
    return { made, place, beside: place + NEW };
  });
  fs.mkdirSync(folder, { recursive: true });
  try {
    for (const { made, beside } of files) copyToDisk(made, beside);
    for (const { place, beside } of files) takePlace(beside, place);
  } finally {
    sweepClips(folder);
  }
}

let atWork = 0;                          // videos that arrive, wait, or are converted
let lastWork = Promise.resolve();        // one video at a time: converting is heavy
/** Handles a request that brings a recorded video: puts ID.mp4 and ID.jpg into the folder. `mayKeep()`: whether it is
 * still the film of that show when it is made. */
export async function saveClip({ req, res }, id, folder, mayKeep = () => true) {
  const refuse = (status, reason) => {
    // It is read all the same: whoever is still sending does not hear an answer.
    req.resume();
    throw new Refused(status, reason);
  };
  if (atWork >= MOST_AT_A_TIME) refuse(409, 'busy');
  const { bavail, bsize } = fs.statfsSync(os.tmpdir());
  if (bavail * bsize < Number(req.headers['content-length'] || 0) + SPARE) refuse(507, 'no space');
  atWork++;
  try {
    return await receiveClip({ req, res }, id, folder, mayKeep);
  } finally {
    atWork--;
  }
}
async function receiveClip({ req, res }, id, folder, mayKeep) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-clip-')), raw = path.join(work, 'raw');
  // Nobody waits for it any more: the next one gets its turn.
  const gone = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) gone.abort();
  });
  try {
    await pipeline(req, fs.createWriteStream(raw));
    const kind = kindOf(raw);
    if (!kind) throw new Refused(415, 'send a webm or mp4 video');
    const mine = lastWork.then(() => {
      gone.signal.throwIfAborted();
      return convert(raw, kind, work, gone.signal);
    });
    lastWork = mine.catch(() => {});
    const { video, still } = await mine;
    // It may be the film of something else that has the same id now.
    if (!mayKeep()) throw new Refused(409, 'changed meanwhile');
    keepClip({ video, still }, id, folder);
    log('clip', id, Math.round(fs.statSync(video).size / 1024) + ' kB');
    return { ok: true };
  } catch (e) {
    if (e instanceof Refused) throw e;
    log('clip failed:', id, e.message);
    const missing = e.code === 'ENOENT' && e.syscall?.startsWith('spawn');
    throw missing ? new Refused(501, 'no ffmpeg') : new Refused(500, 'could not convert');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
/** Makes the clip and its still picture in the folder `work`: { video, still }. */
async function convert(raw, kind, work, signal) {
  const video = path.join(work, 'clip.mp4'), still = path.join(work, 'clip.jpg'), size = `scale=${WIDTH}:-2`;
  // A small file can claim to last for days, so only its beginning is read.
  const from = ['-f', kind, '-t', String(LONGEST_S), ...reading(raw)];
  await ffmpeg([
    ...from, '-vf', `fps=30,${size}`, '-t', String(LONGEST_S), '-an',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video,
  ], signal);
  await ffmpeg([...from, '-ss', String(STILL_AT_S), '-frames:v', '1', '-vf', size, '-q:v', '4', still], signal);
  return { video, still };
}
