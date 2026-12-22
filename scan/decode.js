/* Reads a phone video of the scan pattern: finds the LEDs in the picture
 * and the number each one blinks.
 *
 *   node scan/decode.js VIDEO LEDS [OUT.json]       LEDS: on all strings together
 *
 * Result: { leds, width, height, cycles, points, maybe, shake, lost, room }
 *   width, height   the analysed picture; its long side is SIZE pixels
 *   cycles  how many times the pattern went through
 *   points  [{ id, u, v }]: the LEDs read, and where they are in the picture
 *   maybe   [{ u, v, ids }]: lights whose number is not clear, and what it could be
 *   shake   how far the picture usually moves from one frame to the next, in pixels
 *   lost    the part of the frames that did not match the others: too blurred, or turned away
 *   room    how bright the room is while the pattern is dark, 0 to 255
 *   glare   how many pixels are burnt out white around a light; a small dot has a few
 *
 * Nobody holds a phone quite still. So every frame is first laid over a
 * reference picture, by the lights themselves: those lit in a frame are always
 * some of those in the reference.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { SCAN, codeFor } from '../web/effects/tools/scan.js';
import { ffmpeg, reading } from './ffmpeg.js';

const SIZE = 960;            // long side of the analysed picture
const FPS = 30;
const MOST_CYCLES = 4;       // more only costs time and memory
const BLOB = 45;             // burnt-out pixels around a light: from here on it is a blob, not a dot
const MARGIN = 0.25;         // how much better the best number must fit than the next
const RING = 5;              // pixels: the neighbourhood whose glow is taken away
const mod = (a, n) => ((a % n) + n) % n;

/** What went wrong, as a word the page has a text for. */
export class ScanError extends Error {
  constructor(word, detail = '') { super(word + (detail && ': ' + detail)); this.word = word; }
}

/** Goes through the video in grey frames at FPS, the long side SIZE pixels:
 * each(k, frame, width, height). The frame is good for that call only, so a
 * long video takes no more memory than a short one. Resolves to how many there were. */
function play(file, seconds, each) {
  return new Promise((resolve, reject) => {
    const scale = `scale='if(gt(iw,ih),${SIZE},-2)':'if(gt(iw,ih),-2,${SIZE})'`;
    const ff = spawn(ffmpeg(), ['-v', 'error', '-nostdin', '-threads', '2', ...reading(file), '-t', String(seconds), '-an', '-vf', `fps=${FPS},${scale},format=gray`,
      '-f', 'image2pipe', '-vcodec', 'pgm', 'pipe:1'], { windowsHide: true });
    // Every frame is a PGM picture: "P5\n<w> <h>\n255\n" and then w*h bytes, all of the same size.
    let head = Buffer.alloc(0), frame = null, start = 0, have = 0, width = 0, height = 0, count = 0, err = '';
    ff.stderr.on('data', d => { err = (err + d).slice(-2000); });
    ff.stdout.on('data', chunk => {
      if (!frame) {
        head = Buffer.concat([head, chunk]);
        const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(head.subarray(0, 40).toString('latin1'));
        if (!m) return;
        start = m[0].length; width = +m[1]; height = +m[2]; frame = Buffer.alloc(start + width * height); chunk = head;
      }
      for (let at = 0; at < chunk.length;) {
        const part = Math.min(chunk.length - at, frame.length - have);
        chunk.copy(frame, have, at, at + part); at += part; have += part;
        if (have === frame.length) { each(count++, frame.subarray(start), width, height); have = 0; }
      }
    });
    ff.on('error', e => reject(new ScanError(e.code === 'ENOENT' ? 'no_ffmpeg' : 'no_video', e.message)));
    // What it could read of a damaged video may well be enough.
    ff.on('close', () => (count ? resolve(count) : reject(new ScanError('no_video', err.trim()))));
  });
}

// ----------------------------------------------------------------- the lights
/** Bright, sharp local peaks of a picture: how much each one stands out from the ring around it. */
function peaksOf(img, width, height, least) {
  const found = [], M = RING + 2;
  for (let y = M; y < height - M; y++)
    for (let x = M, i = y * width + M; x < width - M; x++, i++) {
      const v = img[i];
      if (v < least || v < img[i - 1] || v <= img[i + 1] || v < img[i - width] || v <= img[i + width]) continue;
      if (v < img[i - width - 1] || v < img[i - width + 1] || v <= img[i + width - 1] || v <= img[i + width + 1]) continue;
      const ring = (img[i - RING] + img[i + RING] + img[i - RING * width] + img[i + RING * width]
        + img[i - 4 - 4 * width] + img[i + 4 - 4 * width] + img[i - 4 + 4 * width] + img[i + 4 + 4 * width]) / 8;
      if (v - ring < least) continue;
      let sw = 0, sx = 0, sy = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const w = Math.max(0, img[i + dy * width + dx] - ring);
        sw += w; sx += w * dx; sy += w * dy;
      }
      found.push({ x, y, u: x + sx / sw, v: y + sy / sw, out: v - ring, ring });
    }
  return found;
}
/** The brightest `most` of the peaks, none nearer to a brighter one than `apart` pixels. */
function brightest(peaks, most, apart = 3) {
  const taken = new Set(), kept = [], cell = (x, y) => Math.floor(x / apart) * 4096 + Math.floor(y / apart);
  for (const p of [...peaks].sort((a, b) => b.out - a.out)) {
    let near = false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) near ||= taken.has(cell(p.u + dx * apart, p.v + dy * apart));
    if (near) continue;
    taken.add(cell(p.u, p.v)); kept.push(p);
    if (kept.length === most) break;
  }
  return kept;
}

// ----------------------------------------------------------------- the motion
// Where a point of the reference is in a frame: turned and scaled by (a, b), moved by (dx, dy).
const STILL = { a: 1, b: 0, dx: 0, dy: 0 };
const place = (m, u, v) => [m.a * u - m.b * v + m.dx, m.b * u + m.a * v + m.dy];

/** The peaks of a reference picture, quickly found around a place. */
function lookup(peaks) {
  const CELL = 16, cells = new Map(), key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  for (const p of peaks) { const k = key(p.u, p.v); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  return function* near(u, v) {
    for (let dx = -CELL; dx <= CELL; dx += CELL) for (let dy = -CELL; dy <= CELL; dy += CELL) yield* cells.get(key(u + dx, v + dy)) || [];
  };
}
/** How a frame moved against the reference, starting from a guess; null if they do not match. */
function motion(near, peaks, guess) {
  if (peaks.length < 8) return null;
  // Back into the reference with the guess; then the shift most pairs agree on.
  const back = m => { const d = m.a * m.a + m.b * m.b; return p => { const x = p.u - m.dx, y = p.v - m.dy; return [(m.a * x + m.b * y) / d, (m.a * y - m.b * x) / d]; }; };
  const REACH = 15, W = 2 * REACH + 1, votes = new Float32Array(W * W);
  const to = back(guess);
  for (const p of peaks) {
    const [u, v] = to(p);
    for (const r of near(u, v)) {
      const dx = Math.round(u - r.u) + REACH, dy = Math.round(v - r.v) + REACH;
      if (dx < 1 || dy < 1 || dx >= W - 1 || dy >= W - 1) continue;
      for (let ex = -1; ex <= 1; ex++) for (let ey = -1; ey <= 1; ey++) votes[(dy + ey) * W + dx + ex] += ex || ey ? 0.5 : 1;
    }
  }
  let top = 0;
  for (let i = 1; i < votes.length; i++) if (votes[i] > votes[top]) top = i;
  const sx = top % W - REACH, sy = Math.floor(top / W) - REACH, moved = place({ ...guess, dx: 0, dy: 0 }, sx, sy);
  let m = { a: guess.a, b: guess.b, dx: guess.dx + moved[0], dy: guess.dy + moved[1] }, share = 0;
  // Then the turn, scale and shift that lay the matching pairs over each other best.
  for (const reach of [4, 3, 2]) {
    const from = back(m), pairs = [];
    for (const p of peaks) {
      const [u, v] = from(p);
      let best = null, d = reach * reach;
      for (const r of near(u, v)) { const e = (u - r.u) ** 2 + (v - r.v) ** 2; if (e < d) { d = e; best = r; } }
      if (best) pairs.push([best, p]);
    }
    share = pairs.length / peaks.length;
    if (pairs.length < 8) return null;
    let mu = 0, mv = 0, pu = 0, pv = 0;
    for (const [r, p] of pairs) { mu += r.u; mv += r.v; pu += p.u; pv += p.v; }
    const n = pairs.length; mu /= n; mv /= n; pu /= n; pv /= n;
    let c = 0, s = 0, q = 0;
    for (const [r, p] of pairs) {
      const x = r.u - mu, y = r.v - mv, X = p.u - pu, Y = p.v - pv;
      c += x * X + y * Y; s += x * Y - y * X; q += x * x + y * y;
    }
    // With few pairs the turn is not to be trusted much: keep it near the guess.
    const hold = 200 * 200;
    const a = (c + hold * m.a) / (q + hold), b = (s + hold * m.b) / (q + hold);
    m = { a, b, dx: pu - (a * mu - b * mv), dy: pv - (b * mu + a * mv) };
  }
  return share > 0.35 ? { ...m, share } : null;
}
/** The motion of every frame against the reference taken at frame `start`; null where it was lost. */
function follow(peaks, reference, start) {
  const near = lookup(reference), moves = new Array(peaks.length).fill(null);
  for (const way of [1, -1]) {
    let guess = STILL;
    for (let f = way > 0 ? start : start - 1; f >= 0 && f < peaks.length; f += way) {
      moves[f] = motion(near, peaks[f], guess);
      if (moves[f]) guess = moves[f];
    }
  }
  return moves;
}

// ---------------------------------------------------------------- the numbers
/** Where the pattern starts: the phase that best matches the overall brightness. */
function findPhase(level, cycle) {
  const mean = level.reduce((a, b) => a + b, 0) / level.length;
  let best = 0, bestScore = -Infinity;
  for (let phase = 0; phase < cycle; phase += 1 / 120) {
    let score = 0;
    level.forEach((v, f) => {
      const slot = Math.floor(mod(f / FPS + phase, cycle) / SCAN.slot_s);
      // Header slots are all on or all off; in the bit slots about half is on.
      if (slot < 4) score += (v - mean) * (slot % 2 === 0 ? 1 : -1);
    });
    if (score > bestScore) { bestScore = score; best = phase; }
  }
  return best;
}

export async function decode(file, leds, progress = () => {}) {
  const code = codeFor(leds), cycle = code.slots * SCAN.slot_s, seconds = MOST_CYCLES * cycle, LEAST = 25;
  // Twice through the video. First every frame's own lights, and the brightest and the darkest frame.
  const own = [], lit = { light: -1 }, dark = { light: 256 };
  let width = 0, height = 0;
  const n = await play(file, seconds, (k, f, w, h) => {
    width = w; height = h;
    own.push(brightest(peaksOf(f, w, h, LEAST), 400));
    let light = 0;
    for (let i = 0; i < f.length; i++) light += f[i];
    light /= f.length;
    if (light > lit.light) Object.assign(lit, { light, frame: Uint8Array.from(f) });
    if (light < dark.light) Object.assign(dark, { light, frame: Uint8Array.from(f) });
    if (k % FPS === 0) progress(0.45 * k / FPS / seconds);
  });
  if (n < 1.5 * cycle * FPS) throw new ScanError('short');
  const level = own.map(list => list.reduce((a, p) => a + p.out, 0)), start = level.indexOf(Math.max(...level)), P = width * height;
  // How many pixels are burnt out while most is lit, and not while most is dark.
  const glare = lit.frame.reduce((sum, v, i) => sum + (v > 240 && dark.frame[i] < 150), 0) / Math.max(4, own[start].length);
  // Lights that are white blobs have no place and no number.
  const failed = word => new ScanError(glare > BLOB ? 'too_bright' : word);
  if (own[start].length < 8) throw failed('no_lights');
  const phase = findPhase(level, cycle);
  let moves = follow(own, own[start], start);

  // Each frame's slot, keeping only frames well inside a slot.
  const slotOf = own.map((_, f) => {
    const x = mod(f / FPS + phase, cycle) / SCAN.slot_s, slot = Math.floor(x), frac = x - slot;
    return frac > 0.3 && frac < 0.8 ? slot : -1;
  });

  // Now the pictures of those: half of them, some 200 MB.
  const frames = [];
  await play(file, seconds, (k, f) => {
    if (slotOf[k] >= 0) frames[k] = Uint8Array.from(f);
    if (k % FPS === 0) progress(0.45 + 0.3 * k / n);
  });
  // Between the long steps there is a moment to tell how far it is.
  const tell = p => { progress(p); return new Promise(setImmediate); };

  // On minus off in the header, all frames laid over each other: bright where
  // an LED is, dark elsewhere. The second time with a better reference.
  let peaks, room = 0;
  for (let round = 0; round < 2; round++) {
    const on = new Float32Array(P), off = new Float32Array(P);
    let nOn = 0, nOff = 0;
    for (let k = 0; k < n; k++) {
      const slot = slotOf[k], m = moves[k];
      if (!frames[k] || slot >= 4 || (!m && slot % 2 === 0)) continue;
      // In the dark there is nothing to follow; the frame before knows best.
      overlay(frames[k], m || lastMove(moves, k), slot % 2 === 0 ? on : off, width, height);
      if (slot % 2 === 0) nOn++; else nOff++;
    }
    if (!nOn || !nOff) throw failed('shaky');
    room = off.reduce((a, v) => a + v, 0) / nOff / P;
    const diff = on;
    for (let i = 0; i < P; i++) diff[i] = Math.max(0, on[i] / nOn - off[i] / nOff);
    peaks = brightest(peaksOf(diff, width, height, 12), 2 * leds + 200);
    if (round === 0) moves = follow(own, peaks, start);
    await tell(0.8 + 0.05 * round);
  }
  // A dark or half-lit moment gives too little to go by; only what is lost when all is lit counts.
  const allLit = moves.filter((_, k) => slotOf[k] === 0 || slotOf[k] === 2), lost = allLit.filter(m => !m).length / Math.max(1, allLit.length);
  moves = moves.map((m, k) => m || lastMove(moves, k));
  const { points, maybe } = read(peaks, frames, moves, slotOf, code, width, height);
  progress(1);
  const centre = moves.map(m => place(m, width / 2, height / 2)), steps = centre.slice(1).map(([x, y], k) => Math.hypot(x - centre[k][0], y - centre[k][1]));
  return {
    leds, width, height, cycles: +(n / FPS / cycle).toFixed(1), points, maybe,
    shake: +steps.sort((a, b) => a - b)[Math.floor(0.9 * steps.length)].toFixed(2), lost: +lost.toFixed(2), room: Math.round(room), glare: Math.round(glare),
  };
}
const lastMove = (moves, k) => { for (let d = 1; d < moves.length; d++) { const m = moves[k - d] || moves[k + d]; if (m) return m; } return STILL; };
/** Adds a frame to a sum, moved back onto the reference. */
function overlay(f, m, sum, width, height) {
  for (let y = 0; y < height; y++) {
    let u = -m.b * y + m.dx, v = m.a * y + m.dy;
    for (let x = 0, i = y * width; x < width; x++, i++, u += m.a, v += m.b) {
      const X = Math.floor(u), Y = Math.floor(v);
      if (X < 0 || Y < 0 || X >= width - 1 || Y >= height - 1) continue;
      const j = Y * width + X, p = u - X, q = v - Y;
      sum[i] += (f[j] * (1 - p) + f[j + 1] * p) * (1 - q) + (f[j + width] * (1 - p) + f[j + width + 1] * p) * q;
    }
  }
}

/** Reads each peak's number from its brightness in the bit slots. */
function read(peaks, frames, moves, slotOf, code, width, height) {
  const sum = peaks.map(() => new Float64Array(code.slots)), count = new Float64Array(code.slots);
  const ring = Array.from({ length: 12 }, (_, k) => [RING * Math.cos(k / 6 * Math.PI), RING * Math.sin(k / 6 * Math.PI)]);
  frames.forEach((f, k) => {
    const slot = slotOf[k];
    count[slot]++;
    const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : f[y * width + x]);
    peaks.forEach((pk, i) => {
      const [u, v] = place(moves[k], pk.u, pk.v), x = Math.round(u), y = Math.round(v);
      // Light scattered in the needles from other LEDs lies over the whole
      // neighbourhood; what a ring around the peak gets is taken away.
      let around = 0;
      for (const [dx, dy] of ring) around += at(Math.round(u + dx), Math.round(v + dy));
      sum[i][slot] += (at(x, y) + at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1)) / 5 - around / ring.length;
    });
  });
  const found = new Map(), maybe = [];
  peaks.forEach((pk, i) => {
    const mean = s => sum[i][s] / Math.max(1, count[s]);
    const swing = (mean(0) + mean(2) - mean(1) - mean(3)) / 2;
    if (swing < 8) return;
    // Of all the numbers, take the one whose blinking matches best. A
    // single unclear bit is then settled by the parity bit; the runner-up
    // must be clearly worse, or the peak is two LEDs mixed, or noise.
    const d = Array.from({ length: code.bits }, (_, b) => (mean(4 + 2 * b) - mean(5 + 2 * b)) / swing);
    const scores = code.codes.map((bits, id) => [id, bits.reduce((a, bit, b) => a + (bit ? d[b] : -d[b]), 0)]).sort((a, b) => b[1] - a[1]);
    const best = scores[0][1], sure = scores.length > 1 ? (best - scores[1][1]) / 2 : 1;
    const clear = d.reduce((a, v) => a + Math.abs(v), 0) / code.bits;
    const here = { u: +pk.u.toFixed(2), v: +pk.v.toFixed(2) };
    if (sure < MARGIN || clear < 0.3) {
      if (clear > 0.3) maybe.push({ ...here, ids: scores.filter(([, s]) => best - s < 2 * MARGIN).slice(0, 8).map(([id]) => id) });
      return;
    }
    // The needles around an LED blink its number too, only weaker.
    const id = scores[0][0], had = found.get(id), trust = swing * sure;
    if (!had || had.trust < trust) found.set(id, { trust, point: { id, ...here } });
  });
  return { points: [...found.values()].map(f => f.point).sort((a, b) => a.id - b.id), maybe };
}

export { FPS };

if (process.argv[1] === import.meta.filename) {
  const [file, leds, out] = process.argv.slice(2);
  decode(file, Number(leds)).then(view => {
    if (out) fs.writeFileSync(out, JSON.stringify(view));
    const { points, maybe, ...rest } = view;
    console.log(`${points.length} LEDs read, ${maybe.length} unclear`, JSON.stringify(rest));
  }).catch(e => { console.error(e.message); process.exitCode = 1; });
}
