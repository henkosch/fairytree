/* Reads a phone video of the scan pattern: finds the LEDs in the picture
 * and the number each one blinks.
 *
 *   node scan/decode.js VIDEO [OUT.json]
 *
 * Result: { width, height, cycles, points: [{ id, u, v, strength, sure }] },
 * u and v in pixels of the decoded picture (its long side is SIZE pixels).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { N } from '../web/effects/lib/math.js';
import { SCAN, SCAN_BITS, SCAN_SLOTS, scanCodes } from '../web/effects/tools/scan.js';

const SIZE = 960;            // long side of the analysed picture
const MARGIN = 0.25;         // how much better the best number must fit than the next
const RING = 5;              // pixels: the neighbourhood whose glow is taken away
const FPS = 30;
// ffmpeg from the FFMPEG environment variable, else from the PATH.
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

/** Grey frames of the video at FPS, the long side SIZE pixels. */
function readFrames(file) {
  return new Promise((resolve, reject) => {
    const scale = `scale='if(gt(iw,ih),${SIZE},-2)':'if(gt(iw,ih),-2,${SIZE})'`;
    const ff = spawn(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=${FPS},${scale},format=gray`, '-f', 'image2pipe', '-vcodec', 'pgm', 'pipe:1']);
    const frames = [];
    let buf = Buffer.alloc(0), width = 0, height = 0, err = '';
    ff.stderr.on('data', d => { err += d; });
    ff.stdout.on('data', chunk => {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      for (;;) {
        // A PGM frame: "P5\n<w> <h>\n255\n" and then w*h bytes.
        const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(buf.subarray(0, 40).toString('latin1'));
        if (!m) break;
        width = +m[1]; height = +m[2];
        const size = m[0].length + width * height;
        if (buf.length < size) break;
        frames.push(new Uint8Array(buf.subarray(m[0].length, size)));
        buf = buf.subarray(size);
      }
    });
    ff.on('error', reject);
    ff.on('close', code => (code === 0 && frames.length ? resolve({ frames, width, height }) : reject(new Error('ffmpeg: ' + (err || code)))));
  });
}

/** Where the pattern starts: the phase that best matches the overall brightness. */
function findPhase(frames, active) {
  const level = frames.map(f => { let s = 0; for (const i of active) s += f[i]; return s / active.length; });
  const mean = level.reduce((a, b) => a + b, 0) / level.length;
  const cycle = SCAN_SLOTS * SCAN.slot_s;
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
const mod = (a, n) => ((a % n) + n) % n;

async function decode(file) {
  const { frames, width, height } = await readFrames(file);
  const n = frames.length, P = width * height;
  const cycle = SCAN_SLOTS * SCAN.slot_s;
  if (n < cycle * FPS * 1.2) throw new Error(`video too short: ${(n / FPS).toFixed(1)} s, at least ${(cycle * 1.5).toFixed(0)} s needed`);

  // Pixels that change at all: the LEDs and their glow.
  const hi = new Uint8Array(P), lo = new Uint8Array(P).fill(255);
  for (const f of frames) for (let i = 0; i < P; i++) { if (f[i] > hi[i]) hi[i] = f[i]; if (f[i] < lo[i]) lo[i] = f[i]; }
  const active = [];
  for (let i = 0; i < P; i++) if (hi[i] - lo[i] > 40) active.push(i);
  if (active.length < 50) throw new Error('no blinking lights found');
  const phase = findPhase(frames, active);

  // Each frame's slot, keeping only frames well inside a slot.
  const slotOf = frames.map((_, f) => {
    const x = mod(f / FPS + phase, cycle) / SCAN.slot_s, slot = Math.floor(x), frac = x - slot;
    return frac > 0.3 && frac < 0.8 ? { slot, cycle: Math.floor((f / FPS + phase) / cycle) } : null;
  });

  // On minus off in the header: bright where a LED is, dark elsewhere.
  const on = new Float32Array(P), off = new Float32Array(P);
  let nOn = 0, nOff = 0;
  frames.forEach((f, k) => {
    const s = slotOf[k];
    if (!s || s.slot >= 4) return;
    const acc = s.slot % 2 === 0 ? on : off;
    for (let i = 0; i < P; i++) acc[i] += f[i];
    if (s.slot % 2 === 0) nOn++; else nOff++;
  });
  const diff = new Float32Array(P);
  for (let i = 0; i < P; i++) diff[i] = on[i] / nOn - off[i] / nOff;

  // Bright, sharp local peaks are LEDs; soft glows on the walls are not.
  const R = 3, peaks = [];
  for (let y = R + 3; y < height - R - 3; y++)
    for (let x = R + 3; x < width - R - 3; x++) {
      const v = diff[y * width + x];
      if (v < 25) continue;
      let top = true;
      for (let dy = -R; dy <= R && top; dy++)
        for (let dx = -R; dx <= R; dx++)
          if ((dx || dy) && diff[(y + dy) * width + x + dx] > v) { top = false; break; }
      if (!top) continue;
      let ring = 0;
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2;
        ring += diff[Math.round(y + 6 * Math.sin(a)) * width + Math.round(x + 6 * Math.cos(a))];
      }
      if (ring / 16 > 0.6 * v) continue;
      // Centre of the light, weighted, for less than a pixel's error.
      let sw = 0, sx = 0, sy = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const w = Math.max(0, diff[(y + dy) * width + x + dx] - ring / 16);
          sw += w; sx += w * (x + dx); sy += w * (y + dy);
        }
      peaks.push({ x, y, u: sx / sw, v: sy / sw, strength: v });
    }

  // Read each peak's number from its brightness in the bit slots.
  const found = new Map(), dropped = { weak: 0, unsure: 0, twin: 0 };
  for (const pk of peaks) {
    const at = [pk.y * width + pk.x, pk.y * width + pk.x + 1, pk.y * width + pk.x - 1, (pk.y + 1) * width + pk.x, (pk.y - 1) * width + pk.x];
    // Light scattered in the needles from other LEDs lies over the whole
    // neighbourhood; what a ring around the peak gets is taken away.
    const ring = [];
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      ring.push(Math.round(pk.y + RING * Math.sin(a)) * width + Math.round(pk.x + RING * Math.cos(a)));
    }
    const sum = new Float64Array(SCAN_SLOTS), count = new Float64Array(SCAN_SLOTS);
    frames.forEach((f, k) => {
      const s = slotOf[k];
      if (!s) return;
      let b = 0, around = 0;
      for (const i of at) b += f[i];
      for (const i of ring) around += f[i];
      sum[s.slot] += b / at.length - around / ring.length; count[s.slot]++;
    });
    const mean = s => sum[s] / Math.max(1, count[s]);
    const swing = (mean(0) + mean(2) - mean(1) - mean(3)) / 2;
    if (swing < 15) { dropped.weak++; continue; }
    // Of the 400 numbers, take the one whose blinking matches best. A
    // single unclear bit is then settled by the parity bit; the runner-up
    // must be clearly worse, or the peak is two LEDs mixed, or noise.
    const d = Array.from({ length: SCAN_BITS }, (_, b) => (mean(4 + 2 * b) - mean(5 + 2 * b)) / swing);
    let id = -1, best = -Infinity, second = -Infinity;
    scanCodes.forEach((code, k) => {
      const score = code.reduce((a, bit, b) => a + (bit ? d[b] : -d[b]), 0);
      if (score > best) { second = best; best = score; id = k; } else if (score > second) second = score;
    });
    const sure = (best - second) / 2;
    const clear = d.reduce((a, v) => a + Math.abs(v), 0) / SCAN_BITS;
    if (process.env.SCAN_DEBUG && (sure < MARGIN || clear < 0.3)) console.log('unsure', pk.x, pk.y, Math.round(swing), sure.toFixed(2), clear.toFixed(2), d.map(v => v.toFixed(2)).join(' '));
    if (sure < MARGIN || clear < 0.3) { dropped.unsure++; continue; }
    const point = { id, u: +pk.u.toFixed(2), v: +pk.v.toFixed(2), strength: Math.round(swing), sure: +sure.toFixed(2) };
    const had = found.get(id);
    if (had) dropped.twin++;
    if (!had || had.strength * had.sure < point.strength * point.sure) found.set(id, point);
  }
  const points = [...found.values()].sort((a, b) => a.id - b.id);
  return { file: path.basename(file), width, height, frames: n, cycles: +(n / FPS / cycle).toFixed(1), peaks: peaks.length, dropped, points };
}

export { decode, FFMPEG, FPS, SIZE };

if (process.argv[1] === import.meta.filename) {
  const [file, out] = process.argv.slice(2);
  decode(file).then(view => {
    const json = JSON.stringify(view);
    if (out) fs.writeFileSync(out, json);
    console.log(`${view.file}: ${view.width}x${view.height}, ${view.cycles} cycles, ${view.peaks} lights, ${view.points.length} LEDs read`, JSON.stringify(view.dropped));
  }).catch(e => { console.error(e.message); process.exitCode = 1; });
}
