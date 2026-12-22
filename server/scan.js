/* The 3D scan with a phone: takes the videos, has them read, works out the
 * layout from them, and puts it into use.
 *
 * A film can be 200 MB, and a phone that locks its screen stops sending. So a
 * video comes in pieces, and goes on where it stopped. The heavy work is done
 * by a process of its own (scan/job.js), one job at a time. A video is deleted
 * as soon as it is read: it shows somebody's home. What was read from it stays,
 * under scans/ in the data folder.
 */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { aboutVideo, whereNext } from '../scan/advice.js';
import { haveFfmpeg } from '../scan/ffmpeg.js';
import { codeFor, SCAN } from '../web/effects/tools/scan.js';
import livingRoom from '../web/trees/living_room.js';
import markedTree from '../web/trees/marked.js';
import naturalTree from '../web/trees/natural.js';
import { jsonBody, send } from './http.js';
import { log } from './log.js';
import { carryOver, sameLights } from './places.js';
import { FIRST } from './show.js';

const MOST_VIDEOS = 12;
const LARGEST = 1e9;                    // bytes of a video
const PIECE = 16e6;                     // bytes sent at once
const SPARE = 300e6;                    // bytes to leave free on the disk
const FORGET_MS = 24 * 3600e3;          // a video that stopped halfway is kept this long
const PATTERN_MS = 45 * 60e3;           // nobody films longer: the pattern was forgotten
const JOB_MS = { decode: 20 * 60e3, solve: 15 * 60e3 };
const DIM = 0.3;
const JOB = path.join(import.meta.dirname, '..', 'scan', 'job.js');

/** What phones and cameras write: MP4, MOV and 3GP, WebM and MKV, AVI. */
function isVideo(head, size) {
  const word = (from, to) => head.toString('latin1', from, to), first = head.readUInt32BE(0);
  // The first box of an MP4 begins with its own length; 1 and 0 have a meaning too.
  const box = first <= 1 || (first >= 8 && first <= size);
  return (box && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(word(4, 8)))
    || first === 0x1a45dfa3 || (word(0, 4) === 'RIFF' && word(8, 11) === 'AVI');
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Each tree has a scan of its own, but the heavy work is one job at a time for
 * all of them: `inHand` is the job, and all are told when it is over. */
let inHand = null;
const waiting = new Set();

const PATTERN = 'scan';
/** Ends the pattern: what was on before it comes back. */
function patternOff(store, show, find, before = store.read('scans/pattern')?.before, fade_s) {
  const { id, params } = before && (before.id === null || (before.id !== PATTERN && find(before.id))) ? before : { id: FIRST };
  show.set(id, params, fade_s);
}
/** For the start, before the program looks at the time. After a short restart
 * somebody is still filming; after a power cut nobody is, and the pattern would
 * be on at full brightness. A clock that is behind tells nothing. */
export function endOldPattern(store, show, find, wall = Date.now) {
  const { id, since } = show.get(), age = wall() - Date.parse(since);
  if (id === PATTERN && !(age >= 0 && age < PATTERN_MS)) patternOff(store, show, find, undefined, 0);
}

/**
 * show        what the tree shows (server/show.js)
 * find        what an id stands for, or null (web/app/catalogue.js)
 * ledsNow     tells how many LEDs each string has
 * setLayout   puts a layout on the tree
 * Answers /api/scan/ACTION with answer(req, res, action, url).
 */
export function openScan(store, { show, find, ledsNow, setLayout }) {
  // Every video: { id, name, size, leds, state, view, problem }. Kept in a file each, without what only matters now.
  //   state: 'sending', 'waiting', 'reading', 'ready' or 'failed'
  const videos = [];
  let map = null;                       // what the solver found, and { of: the ids of the videos it is from, told: the direction the person told }
  let job = null;                       // { what, id, progress, child }
  let closed = false;
  let ffmpeg = null, asked = 0;         // whether it is there, and when we looked
  let unsolved = null;                  // the videos no map came out of: { of, why }, 'few' lights read or 'failed'

  const folder = () => store.folder('scans');
  const film = v => path.join(folder(), v.id + '.video');
  /** What cannot be saved now, on a full disk, still counts until the next start: the lights go on. */
  function save(name, value) { try { store.write('scans/' + name, value); } catch (e) { log(`scan, ${name} not saved:`, e.message); } }
  const keep = v => save(v.id, { ...v, receiving: undefined });
  const saveList = () => save('list', { ids: videos.map(v => v.id) });
  const inUse = () => store.read('layout');

  // ------------------------------------------------ what was there before a restart
  if (store.has('scans/list')) {
    for (const id of store.read('scans/list')?.ids || []) {
      const v = store.read('scans/' + id);
      if (!v?.id || (v.state === 'ready' && !v.view?.points)) continue;
      if (v.state === 'reading') v.state = 'waiting';
      if (v.state !== 'ready' && !fs.existsSync(film(v))) continue;
      videos.push(v);
    }
    map = store.read('scans/map') || null;
    if (!map?.layout) map = null;
    sweep();
  }

  function drop(...gone) {
    if (!gone.length) return;
    for (const v of gone) { videos.splice(videos.indexOf(v), 1); if (job?.id === v.id) stopJob(); }
    sweep();
    saveList();
  }
  /** Deletes what belongs to no video any more. Windows refuses while a process still reads it: then the next time. */
  function sweep() {
    const known = new Set(['list', 'map', 'pattern', ...videos.map(v => v.id)]);
    let files = [];
    try { files = fs.readdirSync(folder()); } catch (e) { /* the next time */ }
    for (const file of files) if (!known.has(file.split('.')[0])) fs.rm(path.join(folder(), file), { force: true }, () => {});
  }
  const have = v => { try { return fs.statSync(film(v)).size; } catch (e) { return 0; } };
  const tidy = setInterval(() => {
    if (store.has('scans/list')) sweep();
    drop(...videos.filter(v => v.state === 'sending' && !v.receiving && Date.now() - v.since > FORGET_MS));
    if (patternOn() && Date.now() - patternSince > PATTERN_MS) pattern(false);
  }, 60e3);
  tidy.unref();

  // ------------------------------------------------------------- the pattern
  // What was on before is kept, so it comes back also after a restart in between.
  const patternOn = () => show.get().id === PATTERN;
  let before, patternSince = patternOn() ? Date.parse(show.get().since) : 0;
  /** The pattern counts through the LEDs of the layout, so there must be one for the strings there are. */
  function fitLayout() {
    const leds = ledsNow(), now = (inUse() || livingRoom).strings.map(s => s.points.length);
    // Wound the way the owner said when setting up the lights.
    const { wound } = inUse() || {};
    if (!same(leds, now)) use({ ...naturalTree({ leds, ...wound }), ...(wound && { wound }), guessed: true });
  }
  function pattern(on, params = {}) {
    if (on) {
      if (!patternOn()) { before = show.get(); save('pattern', { before }); }
      fitLayout();
      patternSince = Date.now();
      show.set(PATTERN, params);
    } else if (patternOn()) {
      patternOff(store, show, find, before);
      before = undefined;
    }
  }

  // -------------------------------------------------------------- the layout
  /** Which way the wire goes round, if somebody said it. It is kept with the layout,
   * whether it was said here or when setting up the lights: the last word counts. */
  const direction = () => inUse()?.wound?.clockwise ?? lastTold;
  function use(layout) {
    store.write('layout_before', inUse());
    store.write('layout', layout);
    setLayout(layout);
  }
  /** A measured layout. What the owner said about the winding stays with it, but
   * where that is the other way round than it turned out, it was a mistake. */
  function measured({ strings }, clockwise) {
    const wound = { ...inUse()?.wound };
    if (direction() !== undefined) wound.clockwise = clockwise;
    return Object.keys(wound).length ? { strings, wound } : { strings };
  }
  const isUsed = ({ strings }) => same(strings, inUse()?.strings);

  // ---------------------------------------------------------------- the jobs
  function start(what, id, message, done) {
    // Node clears up only when it has to; on a Raspberry Pi with 1 GB it has to early.
    const child = fork(JOB, { execArgv: ['--max-old-space-size=256', '--max-semi-space-size=2'], stdio: ['ignore', 'ignore', 'pipe', 'ipc'], serialization: 'advanced' });
    const mine = inHand = job = { what, id, progress: 0, child }, late = setTimeout(() => child.kill('SIGKILL'), JOB_MS[what]);
    let answer = null, said = '';
    child.stderr.on('data', d => { said = (said + d).slice(-500); });
    child.on('error', e => { said = e.message; });
    child.on('message', m => { if (m.progress) mine.progress = m.progress; else answer = m; });
    child.on('close', () => {
      clearTimeout(late);
      if (inHand === mine) { inHand = null; for (const next of waiting) if (next !== work) setImmediate(next); }
      if (job !== mine) return;                 // stopped: nobody waits for it
      job = null;
      if (!answer) answer = { failed: 'failed', detail: said.trim().split('\n').at(-1) };
      if (answer.failed) log(`scan, ${what}:`, answer.failed, answer.detail || '');
      done(answer);
      work();
    });
    child.send(message, () => {});
  }
  function stopJob() { const { child } = job; job = null; child.once('close', () => { sweep(); work(); }); child.kill('SIGKILL'); }

  const ready = () => { const leds = ledsNow(); return videos.filter(v => v.state === 'ready' && same(v.leds, leds)); };
  const madeOf = list => list.map(v => v.id).join(' ');
  /** The next thing to do: read a video, or work out the map again from all of them. */
  function work() {
    matchDirection();
    if (job || inHand || closed) return;
    const next = ffmpeg !== false && videos.find(v => v.state === 'waiting');
    if (next) {
      next.state = 'reading';
      return start('decode', next.id, { what: 'decode', file: film(next), leds: next.leds.reduce((a, n) => a + n, 0) }, ({ done, failed }) => {
        if (failed === 'no_ffmpeg') { ffmpeg = false; next.state = 'waiting'; return; }
        Object.assign(next, done ? { state: 'ready', view: done, problem: aboutVideo(done) } : { state: 'failed', problem: failed });
        fs.rm(film(next), { force: true, maxRetries: 5, recursive: true }, () => {});
        if (videos.includes(next)) keep(next);
        log(`scan: ${done ? done.points.length : 0} LEDs read from a video`);
      });
    }
    const list = ready();
    if (!list.length || madeOf(list) === map?.of || madeOf(list) === unsolved?.of) return;
    const told = direction(), message = { what: 'solve', views: list.map(v => v.view), sizes: list[0].leds, hints: { clockwise: told } };
    start('solve', null, message, ({ done, failed }) => {
      unsolved = done ? null : { of: madeOf(list), why: failed ? 'failed' : 'few' };
      if (!done) return;
      map = { of: madeOf(list), told, ...done };
      save('map', map);
      matchDirection();                         // it may have been said again meanwhile
      log(`scan: a map from ${list.length} videos, ${done.seen.filter(n => n > 1).length} of ${done.seen.length} LEDs seen well`);
    });
  }
  let lastTold = map?.told;                     // for as long as there is no layout to keep it with
  /** If the videos fit two trees, one the other's mirror image, the map is the one
   * that goes as somebody said. Both are kept: it may be corrected, here or in the setup. */
  function matchDirection() {
    const clockwise = direction();
    if (!map?.other || clockwise === undefined || clockwise === map.told) return;
    const { other, of, told, ...one } = map;
    map = one.clockwise === clockwise ? { ...one, other, of, told: clockwise } : { ...other, other: one, of, told: clockwise };
    save('map', map);
  }
  /** Somebody looked, and says which way it goes. */
  function settle(clockwise) {
    // The layout to go back to is of the same strings: the mistake would come back with it.
    for (const name of ['layout_before', 'layout']) {
      const layout = store.has(name) && store.read(name);
      if (layout && (name === 'layout' || typeof layout.wound?.clockwise === 'boolean')) store.write(name, { ...layout, wound: { ...layout.wound, clockwise } });
    }
    lastTold = clockwise;
    matchDirection();
  }

  // ------------------------------------------------------------- the answers
  function state() {
    if (Date.now() - asked > 10e3 && !ffmpeg) { asked = Date.now(); haveFfmpeg().then(there => { ffmpeg = there; work(); }); }
    work();                                     // the strings may have told their length only now
    const leds = ledsNow(), list = ready(), fresh = map && list.length && same(map.layout.strings.map(s => s.points.length), leds);
    return {
      ffmpeg, system: process.platform, leds, wound: inUse()?.wound ?? null, cycle_s: codeFor(leds.reduce((a, n) => a + n, 0)).slots * SCAN.slot_s,
      pattern: patternOn() && !show.get().params?.point, before: store.has('layout_before'),
      videos: videos.map(v => ({
        id: v.id, name: v.name, size: v.size, state: v.state, have: v.state === 'sending' ? have(v) : v.size,
        progress: job?.id === v.id ? job.progress : 0, read: v.view?.points.length ?? 0,
        problem: v.state === 'ready' && !same(v.leds, leds) ? 'other_lights' : v.problem ?? null,
      })),
      solving: job?.what === 'solve' ? job.progress : null,
      unsolved: unsolved && unsolved.of === madeOf(list) ? unsolved.why : null,
      map: fresh ? {
        id: [map.of, map.clockwise].join(' '), old: ![map.of, unsolved?.of].includes(madeOf(list)), used: isUsed(map.layout), poor: !!map.poor,
        mirror: map.other ? (map.told === undefined ? 'ask' : 'told') : null,
        well: map.seen.filter(n => n > 1).length, once: map.seen.filter(n => n === 1).length, guessed: map.seen.filter(n => n === 0).length,
        turns: map.turns, clockwise: map.clockwise,
      } : null,
      next: fresh ? whereNext(map.sides, map.layout, map.seen) : list.length ? 'left' : 'front',
    };
  }

  function announce({ name, size }) {
    if (!Number.isInteger(size) || size <= 0) return [400, 'no_video'];
    if (size > LARGEST) return [413, 'too_large'];
    name = String(name).slice(0, 100);
    const half = videos.find(v => v.state === 'sending' && v.name === name && v.size === size);
    if (half) return [200, half];
    if (videos.length >= MOST_VIDEOS) return [409, 'too_many'];
    const { bavail, bsize } = fs.statfsSync(folder());
    if (bavail * bsize < size + SPARE) return [507, 'no_space'];
    const v = { id: `${Date.now().toString(36)}${videos.length}`, name, size, since: Date.now(), leds: ledsNow(), state: 'sending' };
    fs.writeFileSync(film(v), '');
    videos.push(v);
    keep(v); saveList();
    return [200, v];
  }
  /** The next piece of a video: a raw body, from the byte `at` on. */
  async function receive(req, res, url) {
    const v = videos.find(v => v.id === url.searchParams.get('id')), at = Number(url.searchParams.get('at')), length = Number(req.headers['content-length'] || 0);
    const refuse = (status, error) => { req.resume(); send(res, status, { error, have: v ? have(v) : 0 }); };
    if (!v || v.state !== 'sending') return refuse(404, 'unknown');
    // The answer to the last piece may have been lost, or its connection hangs: the page asks and goes on from there.
    if (v.receiving) { v.receiving.destroy(); return refuse(409, 'busy'); }
    if (at !== have(v)) return refuse(409, 'at');
    if (!length || length > PIECE || at + length > v.size) return refuse(413, 'too_large');
    v.receiving = req;
    // What arrived is kept, also when the phone goes away halfway.
    try { await pipeline(req, fs.createWriteStream(film(v), { flags: 'a' })); } catch (e) { return res.destroyed || refuse(e.code === 'ENOSPC' ? 507 : 500, e.code === 'ENOSPC' ? 'no_space' : 'not_saved'); }
    finally { v.receiving = null; }
    if (!videos.includes(v)) { sweep(); return refuse(404, 'unknown'); }
    if (!isVideo(firstBytes(film(v)), v.size)) { drop(v); return refuse(415, 'no_video'); }
    if (have(v) === v.size) { v.state = 'waiting'; keep(v); work(); }
    send(res, 200, { have: have(v) });
  }
  function firstBytes(file) {
    const head = Buffer.alloc(12), from = fs.openSync(file, 'r');
    try { fs.readSync(from, head, 0, 12, 0); } finally { fs.closeSync(from); }
    return head;
  }

  /** Marks set by hand: only what can be a tree. */
  function fromMarks({ strings, clockwise, stacked, width }) {
    const leds = ledsNow();
    if (!Array.isArray(strings) || strings.length !== leds.length) return null;
    const marks = strings.map((list, s) => (Array.isArray(list) ? [...new Set(list.filter(i => Number.isInteger(i) && i >= 0 && i < leds[s]))].sort((a, b) => a - b) : []));
    return markedTree({ leds, marks, clockwise: !!clockwise, stacked: !!stacked, width: Math.min(1.5, Math.max(0.2, Number(width) || 0.46)) });
  }

  const POST = {
    pattern({ on, dim }) { pattern(!!on, dim ? { level: SCAN.level.map(v => Math.round(DIM * v)) } : {}); },
    /** One bright LED, and the marks set so far: for telling the map by hand. */
    point({ string, at, marks }) { if (Number.isInteger(string) && Number.isInteger(at)) pattern(true, { point: [string, at], marks: Array.isArray(marks) ? marks : [] }); },
    remove({ id, all }) {
      drop(...videos.filter(v => all || v.id === id));
      if (!videos.some(v => v.state === 'ready')) { map = null; lastTold = undefined; save('map', {}); }
      work();
    },
    settle({ clockwise }) { if (typeof clockwise === 'boolean') settle(clockwise); },
    use() { if (map) { use(measured(map.layout, map.clockwise)); pattern(false); } },
    by_hand(body) { const layout = fromMarks(body); if (layout) { use(measured(layout, !!body.clockwise)); pattern(false); } },
    /** Back to the layout before, and with another go forth again. */
    back() { if (store.has('layout_before')) use(store.read('layout_before')); },
  };

  waiting.add(work); setImmediate(work);
  return {
    /** The strings are others now, or in another order. The layout to go back to
     * takes its points along; the videos count the strings as they were. */
    reordered(before, after) {
      if (store.has('layout_before')) { const old = store.read('layout_before'); if (old) store.write('layout_before', carryOver(old, before, after)); }
      if (after.length === before.length && after.every((s, i) => sameLights(s, before[i]))) return;
      map = null; lastTold = undefined;
      if (!videos.length) return;
      save('map', {});
      for (const v of [...videos]) if (v.state === 'ready') { v.leds = []; keep(v); } else drop(v);
    },
    async answer(req, res, action, url) {
      if (req.method === 'GET' && action === 'state') return send(res, 200, state());
      if (req.method === 'GET' && action === 'map') return map ? send(res, 200, { layout: map.layout, seen: map.seen, sides: map.sides }) : send(res, 404, { error: 'unknown' });
      if (req.method === 'POST' && action === 'upload') return receive(req, res, url);
      if (req.method === 'POST' && action === 'video') return jsonBody(req, res, body => {
        const [status, v] = announce(body);
        send(res, status, status === 200 ? { id: v.id, have: have(v), piece: PIECE } : { error: v });
      });
      if (req.method === 'POST' && Object.hasOwn(POST, action)) return jsonBody(req, res, body => { POST[action](body); send(res, 200, state()); });
      send(res, 404, { error: 'unknown' });
    },
    close() { closed = true; waiting.delete(work); clearInterval(tidy); if (job) { const { child } = job; job = null; child.kill('SIGKILL'); } },
  };
}
