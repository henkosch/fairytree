/* Test for the scan: makes phone-like videos of a tree whose LEDs are not
 * where the spiral map says, decodes them, solves, and reports how close
 * the answer is to the truth.
 *
 *   node scan/synth.js [OUT_DIR]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { N } from '../web/effects/lib/math.js';
import { Random } from '../web/effects/lib/random.js';
import { spiral as tree, spiral2 as tree2 } from '../web/effects/lib/tree.js';
import { scanLit } from '../web/effects/tools/scan.js';
import { decode, FFMPEG } from './decode.js';
import { solve, project, rotation } from './solve.js';

const W = 540, H = 960, FPS = 30, SECONDS = 14;
const dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'treescan-'));
const r = Random(4242);

// The "real" tree: each turn twisted and squashed differently, the second
// string not exactly half a turn up, and some jitter.
const truth = tree.concat(tree2).map(([, a, x, y, z], id) => {
  const turn = Math.floor(z / 3), second = id >= N;
  const twist = 0.35 * Math.sin(turn * 1.7 + (second ? 0.9 : 0)) + (second ? 0.5 : 0);
  const R = Math.hypot(x, y) * (1 + 0.12 * Math.sin(turn * 2.3)) + r.uniform(-0.3, 0.3);
  return [R * Math.cos(a + twist), R * Math.sin(a + twist), z + (second ? -0.4 : 0) + r.uniform(-0.3, 0.3)];
});

// Four phones over 120 degrees, about three tree heights away, handheld.
const cams = [-60, -20, 20, 60].map(deg => {
  const yaw = (deg + 180) * Math.PI / 180, dist = 70, f = 0.75 * H;
  const fwd = [Math.cos(yaw), Math.sin(yaw), 0];
  const p = [yaw, r.uniform(-0.08, 0.08), r.uniform(-0.04, 0.04), -dist * fwd[0], -dist * fwd[1], 11 + r.uniform(-2, 2), f];
  return { p, R: rotation(p[0], p[1], p[2]), deg, phase: r.uniform(0, 6) };
});

function render(cam, t, hidden) {
  const img = new Float32Array(W * H);
  const gain = 1 + 0.2 * Math.sin(t * 0.7 + cam.deg);            // the phone adjusting exposure
  for (let i = 0; i < W * H; i++) img[i] = 6 + 4 * Math.random();
  truth.forEach((X, id) => {
    if (hidden[id] || !scanLit(t + cam.phase, id < N ? 1 : 2, id % N)) return;
    const q = project(cam, W / 2, H / 2, X);
    if (!q) return;
    for (let dy = -9; dy <= 9; dy++)
      for (let dx = -9; dx <= 9; dx++) {
        const x = Math.round(q[0]) + dx, y = Math.round(q[1]) + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d2 = (x - q[0]) ** 2 + (y - q[1]) ** 2;
        img[y * W + x] += gain * (190 * Math.exp(-d2 / 4) + 18 * Math.exp(-d2 / 60));
      }
  });
  return Buffer.from(Uint8Array.from(img, v => Math.min(255, v)));
}

function film(cam, file) {
  // LEDs on the far side of the tree are mostly behind branches.
  const hidden = truth.map(X => {
    const toCam = norm2([cam.p[3] - X[0], cam.p[4] - X[1]]), out = norm2([X[0], X[1]]);
    return toCam[0] * out[0] + toCam[1] * out[1] < -0.2 ? Math.random() < 0.75 : Math.random() < 0.1;
  });
  return new Promise((resolve, reject) => {
    const ff = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-r', `${FPS}`, '-i', 'pipe:0',
      '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', file]);
    ff.on('close', code => (code === 0 ? resolve(hidden) : reject(new Error('ffmpeg ' + code))));
    (async () => {
      for (let f = 0; f < SECONDS * FPS; f++)
        if (!ff.stdin.write(render(cam, f / FPS, hidden))) await new Promise(res => ff.stdin.once('drain', res));
      ff.stdin.end();
    })();
  });
}
const norm2 = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l]; };

/** Best rotation, shift and scale of A onto B (the solution's frame is free). */
function align(A, B) {
  const mean = P => [0, 1, 2].map(k => P.reduce((s, p) => s + p[k], 0) / P.length);
  const ma = mean(A), mb = mean(B);
  // Rotation about the vertical only, plus a shift: enough here, up is known.
  let best = { err: Infinity };
  for (let deg = -180; deg < 180; deg += 0.5) {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    const moved = A.map(p => { const x = p[0] - ma[0], y = p[1] - ma[1]; return [c * x - s * y + mb[0], s * x + c * y + mb[1], p[2] - ma[2] + mb[2]]; });
    const err = moved.reduce((e, p, i) => e + (p[0] - B[i][0]) ** 2 + (p[1] - B[i][1]) ** 2 + (p[2] - B[i][2]) ** 2, 0);
    if (err < best.err) best = { err, moved };
  }
  return best.moved;
}

(async () => {
  console.log('videos in', dir);
  const views = [];
  for (const [k, cam] of cams.entries()) {
    const file = path.join(dir, `view${k + 1}.mp4`);
    if (!fs.existsSync(file)) await film(cam, file);      // reuse the videos of an earlier run
    const view = await decode(file);
    const wrong = view.points.filter(pt => {
      const q = project(cam, W / 2, H / 2, truth[pt.id]);
      return !q || Math.hypot(q[0] - pt.u, q[1] - pt.v) > 4;
    }).length;
    console.log(`view ${k + 1} (${cam.deg}°): ${view.peaks} lights, ${view.points.length} LEDs read, ${wrong} misread`);
    views.push(view);
  }
  const t0 = Date.now();
  const { X, seen } = solve(views, m => console.log('  ' + m));
  console.log(`solved in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const report = (label, ids) => {
    const A = align(ids.map(i => X[i]), ids.map(i => truth[i]));
    const errs = A.map((p, k) => Math.hypot(p[0] - truth[ids[k]][0], p[1] - truth[ids[k]][1], p[2] - truth[ids[k]][2])).sort((a, b) => a - b);
    const prior = tree.concat(tree2).map(L => [L[2], L[3], L[4]]);
    const P = align(ids.map(i => prior[i]), ids.map(i => truth[i]));
    const perrs = P.map((p, k) => Math.hypot(p[0] - truth[ids[k]][0], p[1] - truth[ids[k]][1], p[2] - truth[ids[k]][2])).sort((a, b) => a - b);
    const q = (e, f) => e[Math.floor(f * (e.length - 1))].toFixed(2);
    console.log(`${label.padEnd(22)} ${String(ids.length).padStart(3)} LEDs  error median ${q(errs, 0.5)}  90% ${q(errs, 0.9)}  (spiral map: ${q(perrs, 0.5)} / ${q(perrs, 0.9)})`);
  };
  const all = [...Array(2 * N).keys()];
  report('all', all);
  report('seen twice or more', all.filter(i => seen[i] >= 2));
  report('seen once', all.filter(i => seen[i] === 1));
  report('not seen', all.filter(i => seen[i] === 0));
})().catch(e => { console.error(e); process.exitCode = 1; });
