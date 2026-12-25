/* The videos of a scan. A film can be 200 MB, and a phone that locks its screen
 * stops sending. So a video comes in pieces, and goes on where it stopped. It is
 * deleted as soon as it is read, for it shows somebody's home. What was read from
 * it stays: a file for each video under scans/ in the data folder.
 *
 * @typedef {object} Video
 * @property {string} id
 * @property {string} name      what the phone calls it
 * @property {number} size      in bytes, when all of it is there
 * @property {number} since     when it was announced
 * @property {number[]} leds    of each string at that time; none if the strings are others now
 * @property {number[]} [sharing] of each string, how many LEDs blinked one number; one each if it is not there
 * @property {'sending' | 'waiting' | 'reading' | 'ready' | 'failed'} state
 * @property {object} [view]    what was read from it (server/scan/worker/decode.js)
 * @property {number} [read]    how many LEDs that are
 * @property {string} [problem] what was wrong with it, a word the page has a text for
 */
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Refused } from '../lib/http.js';
import { tryWrite } from '../storage/store.js';

/** They come in pieces no larger than this. */
export const PIECE = 16e6;
const MOST_VIDEOS = 12;
const LARGEST = 1e9;                    // bytes of a video
const SPARE = 300e6;                    // bytes to leave free on the disk
const LONGEST_NAME = 100;
const FORGET_MS = 24 * 3600e3;          // a video that stopped halfway is kept this long
/** What else is in the folder. */
const OTHER_FILES = ['list', 'map', 'pattern'];
const HEAD = 12;                        // bytes at the beginning that tell what a file is

/** What phones and cameras write: MP4, MOV and 3GP, WebM and MKV, AVI. */
function isVideo(head, size) {
  const word = (from, to) => head.toString('latin1', from, to), first = head.readUInt32BE(0);
  // The first box of an MP4 begins with its own length; 1 and 0 have a meaning too.
  const isBox = first <= 1 || (first >= 8 && first <= size);
  const isMp4 = isBox && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(word(4, 8));
  const isMatroska = first === 0x1a45dfa3, isAvi = word(0, 4) === 'RIFF' && word(8, 11) === 'AVI';
  return isMp4 || isMatroska || isAvi;
}
function headOf(file) {
  const head = Buffer.alloc(HEAD), opened = fs.openSync(file, 'r');
  try {
    fs.readSync(opened, head, 0, HEAD, 0);
  } finally {
    fs.closeSync(opened);
  }
  return head;
}
function sizeOf(file) {
  try {
    return fs.statSync(file).size;
  } catch (e) {
    return 0;
  }
}

/** Deletes from the scans of a tree what belongs to none of these videos, those in its list if nothing else is said:
 * above all films, which show somebody's home. Windows refuses while a process still reads one; then it is tried again,
 * and at the next start. */
export function sweepScans(store, ids = store.read('scans/list')?.ids ?? []) {
  const folder = store.pathOf('scans'), known = new Set([...OTHER_FILES, ...ids]);
  let files = [];
  try {
    files = fs.readdirSync(folder);
  } catch (e) { /* there are none, or the next time */ }
  // Only what was made here: somebody may have put something of their own beside it.
  const isOurs = name => (NAME.test(name) || name.endsWith('.video')) && !known.has(name.split('.')[0]);
  for (const file of files.filter(isOurs)) deleteSoon(path.join(folder, file));
}
/** The moment it came, and its number (find). */
const NAME = /^[0-9a-z]{9,10}\./;
const deleteSoon = file => fs.rm(file, { force: true, maxRetries: 5, recursive: true }, () => {});

/** `ledsNow()` tells how many LEDs each string has, `sharingNow()` how many of them share a colour; `onComplete()` is
 * called when all of a video is there. */
export function openVideos({ store, ledsNow, sharingNow, onComplete }) {
  const folder = () => store.folder('scans');
  const fileOf = video => path.join(folder(), video.id + '.video');
  const receiving = new Map();           // video -> the request that is bringing a piece of it
  /** @type {Video[]} */
  const videos = store.has('scans/list') ? readKept() : [];
  let isClosed = false;
  sweep();

  /** What was there before a restart. A file that is damaged costs its video, not the others. */
  function readKept() {
    const all = (store.read('scans/list')?.ids ?? []).map(id => store.read('scans/' + id)).filter(video => video?.id);
    // What was being read is read again.
    const now = all.map(video => (video.state === 'reading' ? { ...video, state: 'waiting' } : video));
    return now.filter(video => (video.state === 'ready' ? video.view?.points : fs.existsSync(fileOf(video))));
  }
  // What cannot be saved now, on a full disk, still counts until the next start: the lights go on.
  const save = video => tryWrite(store, 'scans/' + video.id, video);
  const saveList = () => tryWrite(store, 'scans/list', { ids: videos.map(video => video.id) });
  /** After it was closed the files are somebody else's. */
  function sweep() {
    if (!isClosed) sweepScans(store, videos.map(video => video.id));
  }
  function drop(gone) {
    if (!gone.length) return;
    for (const video of gone) videos.splice(videos.indexOf(video), 1);
    sweep();
    saveList();
  }
  function change(video, changes) {
    Object.assign(video, changes);
    if (videos.includes(video)) save(video);
  }

  /** The one that stopped halfway, or a new one. */
  function find({ name, size }) {
    if (isClosed) throw new Refused(409, 'busy');
    if (size > LARGEST) throw new Refused(413, 'too_large');
    const itsName = name.slice(0, LONGEST_NAME);
    const half = videos.find(video => video.state === 'sending' && video.name === itsName && video.size === size);
    if (half) return half;
    if (videos.length >= MOST_VIDEOS) throw new Refused(409, 'too_many');
    const { bavail, bsize } = fs.statfsSync(folder());
    if (bavail * bsize < size + SPARE) throw new Refused(507, 'no_space');
    const now = Date.now(), id = `${now.toString(36)}${videos.length}`;
    const video = { id, name: itsName, size, since: now, leds: ledsNow(), sharing: sharingNow(), state: 'sending' };
    fs.writeFileSync(fileOf(video), '');
    videos.push(video);
    save(video);
    saveList();
    return video;
  }
  /** Adds what a request brings to the film. What arrived is kept, also when the phone goes away halfway. */
  async function append(video, req) {
    receiving.set(video, req);
    try {
      await pipeline(req, fs.createWriteStream(fileOf(video), { flags: 'a' }));
    } finally {
      receiving.delete(video);
    }
  }
  /** Takes the next piece of a video from a request: what is in it goes from the byte `at` on. */
  async function receive(req, { id, at }) {
    const length = Number(req.headers['content-length'] || 0), video = videos.find(one => one.id === id);
    const have = () => (video ? sizeOf(fileOf(video)) : 0);
    const refused = (status, error) => {
      // The rest of the piece is read all the same: whoever is still sending does not hear an answer.
      req.resume();
      return new Refused(status, error, { have: have() });
    };
    if (isClosed) throw refused(409, 'busy');
    if (video?.state !== 'sending') throw refused(404, 'unknown');
    if (receiving.has(video)) {
      // The answer to the last piece may have been lost, or its connection hangs: the page asks and goes on from there.
      receiving.get(video).destroy();
      throw refused(409, 'busy');
    }
    if (at !== have()) throw refused(409, 'at');
    if (!length || length > PIECE || at + length > video.size) throw refused(413, 'too_large');
    try {
      await append(video, req);
    } catch (e) {
      throw e.code === 'ENOSPC' ? refused(507, 'no_space') : refused(500, 'not_saved');
    }
    if (!videos.includes(video)) {
      sweep();
      throw refused(404, 'unknown');
    }
    if (!isVideo(headOf(fileOf(video)), video.size)) {
      drop([video]);
      throw refused(415, 'no_video');
    }
    if (have() === video.size) {
      change(video, { state: 'waiting' });
      onComplete();
    }
    return { have: have() };
  }

  return {
    all: () => [...videos],
    fileOf, change, drop, sweep, receive,
    /** Somebody wants to send a video: its id, how much of it is there, and how large a piece may be. */
    announce(asked) {
      const video = find(asked);
      return { id: video.id, have: sizeOf(fileOf(video)), piece: PIECE };
    },
    /** It was read, or cannot be: its film is not needed any more. */
    deleteFilm(video) {
      if (!isClosed) deleteSoon(fileOf(video));
    },
    /** Whoever is sending asks again, and goes on with what is there then. */
    close() {
      isClosed = true;
      for (const request of receiving.values()) request.destroy();
    },
    /** What nobody sends any more is given up. */
    tidy() {
      sweep();
      const isForgotten = video => Date.now() - video.since > FORGET_MS && !receiving.has(video);
      drop(videos.filter(video => video.state === 'sending' && isForgotten(video)));
    },
    /** For the page. `progress` is that of the one that is being read, `fits` whether its strings are those of now. */
    state: ({ progress, fits }) => videos.map(video => ({
      id: video.id,
      name: video.name,
      size: video.size,
      state: video.state,
      have: video.state === 'sending' ? sizeOf(fileOf(video)) : video.size,
      progress: video.state === 'reading' ? progress : 0,
      read: video.read ?? video.view?.points.length ?? 0,
      problem: video.state === 'ready' && !fits(video) ? 'other_lights' : video.problem ?? null,
    })),
  };
}
