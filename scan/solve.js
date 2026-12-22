/* Works out where each LED is in the room from several decoded views.
 *
 *   node scan/solve.js VIEW.json VIEW.json ... [--out MAP.json]
 *
 * Unknowns: each LED's place, and each phone position (where it stood,
 * which way it looked, its zoom). It starts from the spiral map and refines
 * both in turns until the LEDs, seen through the phones, land where the
 * videos saw them. Three things hold the answer together:
 *   - what the videos saw (a few pixels of error allowed),
 *   - neighbouring LEDs on a string are at most one wire length apart,
 *   - the spiral map, loosely, for LEDs no video saw.
 * Units: one LED spacing along the wire.
 */
import fs from 'node:fs';
import naturalTree from '../web/trees/natural.js';

const N = 200;             // LEDs on each of the two strings
/** The first guess: both strings in an even spiral, the second between the turns of the first. */
export const GUESS = naturalTree({ leds: [N, N], turns: 7.4, width: 0.5, smooth: true }).strings.flatMap(s => s.points);
const ZTOP = Math.max(...GUESS.map(p => p[2]));

const PIXEL = 2;           // how far a seen LED may be from its picture, in pixels
const PRIOR = 4;           // how far the spiral map may be off, in LED spacings
const WIRE = 1;            // wire length between two LEDs
const BEND = 1.2;          // how far an LED may sit off the line between its neighbours
const STRAY = 2.5;         // a reading seen in one video only, this far from its siblings, is a misread

// ------------------------------------------------------------------ camera
/** Camera rows (right, down, forward) from where it looks and its tilt. */
function rotation(yaw, pitch, roll) {
  const fwd = [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
  const r0 = norm(cross(fwd, [0, 0, 1])), d0 = cross(fwd, r0);
  const c = Math.cos(roll), s = Math.sin(roll);
  return [add(scale(r0, c), scale(d0, s)), add(scale(r0, -s), scale(d0, c)), fwd];
}
/** Camera: [yaw, pitch, roll, x, y, z, focal]; picture centre cx, cy. */
function project(cam, cx, cy, X) {
  const R = cam.R || rotation(cam.p[0], cam.p[1], cam.p[2]);
  const d = [X[0] - cam.p[3], X[1] - cam.p[4], X[2] - cam.p[5]];
  const z = dot(R[2], d);
  if (z < 0.1) return null;
  return [cx + cam.p[6] * dot(R[0], d) / z, cy + cam.p[6] * dot(R[1], d) / z];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = a => scale(a, 1 / Math.hypot(...a));

// ------------------------------------------------- small least squares
/** Gauss-Newton with damping on a few unknowns, numeric derivatives.
 * residuals(x) returns an array; weights are folded into it. */
function refine(x, residuals, steps = 12, eps = 1e-4) {
  let r = residuals(x), cost = r.reduce((a, v) => a + v * v, 0), lambda = 1e-3;
  for (let it = 0; it < steps; it++) {
    const n = x.length, J = [];
    for (let k = 0; k < n; k++) {
      const h = eps * Math.max(1, Math.abs(x[k])), y = x.slice();
      y[k] += h;
      const ry = residuals(y);
      J.push(ry.map((v, i) => (v - r[i]) / h));
    }
    const A = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => J[a].reduce((s, v, i) => s + v * J[b][i], 0)));
    const g = J.map(col => col.reduce((s, v, i) => s + v * r[i], 0));
    let improved = false;
    for (let tries = 0; tries < 6 && !improved; tries++) {
      const M = A.map((row, a) => row.map((v, b) => v + (a === b ? lambda * (v + 1e-9) : 0)));
      const step = solveLinear(M, g.map(v => -v));
      if (!step) { lambda *= 10; continue; }
      const y = x.map((v, k) => v + step[k]), ry = residuals(y), cy = ry.reduce((a, v) => a + v * v, 0);
      if (cy < cost) { x = y; r = ry; improved = cost - cy > 1e-9 * cost; cost = cy; lambda = Math.max(1e-7, lambda / 3); }
      else lambda *= 10;
      if (cy >= cost && tries === 5) return { x, cost };
    }
    if (!improved) break;
  }
  return { x, cost };
}
function solveLinear(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
/** Huber: full weight near, less for far points (likely misread). */
const robust = (r, k) => (Math.abs(r) <= k ? r : Math.sign(r) * Math.sqrt(k * (2 * Math.abs(r) - k)));

// ------------------------------------------------------------------- solve
function solve(views, log = () => {}) {
  const prior = GUESS;
  const X = prior.map(p => p.slice());
  const seen = Array.from({ length: 2 * N }, () => []);           // [view, u, v]
  views.forEach((v, k) => v.points.forEach(pt => seen[pt.id].push([k, pt.u, pt.v])));

  // Where each phone stood: try all around, keep the best fit to the spiral map.
  const cams = views.map((v, k) => {
    const cx = v.width / 2, cy = v.height / 2, pts = v.points;
    const span = Math.max(...pts.map(p => p.v)) - Math.min(...pts.map(p => p.v));
    let best = null;
    for (let yaw = 0; yaw < 360; yaw += 20) {
      const f = 0.8 * Math.max(v.width, v.height), dist = f * ZTOP / Math.max(span, 50);
      const fwd = [Math.cos(yaw * Math.PI / 180), Math.sin(yaw * Math.PI / 180), 0];
      const centre = [0, 0, ZTOP / 2];
      const start = [yaw * Math.PI / 180, 0, 0, centre[0] - dist * fwd[0], centre[1] - dist * fwd[1], centre[2], f];
      const fit = refine(start, p => poseResiduals(p, pts, X, cx, cy), 15);
      if (!best || fit.cost < best.cost) best = fit;
    }
    log(`view ${k + 1}: ${pts.length} LEDs, looks from ${Math.round(best.x[0] * 180 / Math.PI)}°`);
    return { p: best.x, cx, cy };
  });

  const active = views.map(v => v.points);
  // More rounds keep shrinking the picture error, but past ~14 the whole map
  // starts to drift in size and the LEDs get worse (measured with synth.js).
  for (let round = 0; round < (+process.env.ROUNDS || 14); round++) {
    cams.forEach(c => { c.R = rotation(c.p[0], c.p[1], c.p[2]); });
    const guide = siblings(X, prior, seen.map(s => s.length));
    // The LEDs, one at a time, with their neighbours as they are now.
    for (let sweep = 0; sweep < 2; sweep++)
      for (let id = 0; id < 2 * N; id++) {
        const fit = refine(X[id].slice(), x => pointResiduals(id, x, X, prior, guide, seen, cams), 4);
        X[id] = fit.x;
      }
    // Then the phones, given the LEDs. One phone took all videos, so they
    // share one zoom.
    cams.forEach((c, k) => { c.p = refine(c.p, p => poseResiduals(p, active[k], X, c.cx, c.cy), 8).x; });
    if (cams.length >= 3) {
      const f = cams.map(c => c.p[6]).sort((a, b) => a - b)[cams.length >> 1];
      cams.forEach((c, k) => {
        c.p = [...refine(c.p.slice(0, 6), p => poseResiduals([...p, f], active[k], X, c.cx, c.cy), 8).x, f];
      });
    }
    // A number misread from mixed light lands far from where the others put
    // that LED: leave it out for now (it may come back in a later round).
    // A number read in one video only can't be checked against another
    // video, but it can against its siblings on the wire: if it puts the LED
    // far from where they say it is, it is most likely a misread too.
    let total = 0, count = 0, left = 0;
    const readings = new Array(2 * N).fill(0);
    views.forEach(v => v.points.forEach(pt => { readings[pt.id]++; }));
    const near = siblings(X, prior, readings.map(n => (n >= 2 ? 2 : 0)));
    cams.forEach((c, k) => {
      c.R = rotation(c.p[0], c.p[1], c.p[2]);
      const err = views[k].points.map(pt => { const q = project(c, c.cx, c.cy, X[pt.id]); return q ? Math.hypot(q[0] - pt.u, q[1] - pt.v) : Infinity; });
      const limit = Math.max(6, 3 * [...err].sort((a, b) => a - b)[err.length >> 1]);
      const stray = views[k].points.map(pt => {
        if (readings[pt.id] >= 2) return false;
        const g = near[pt.id], q = project(c, c.cx, c.cy, g);
        if (!q) return true;
        const depth = dot(c.R[2], [g[0] - c.p[3], g[1] - c.p[4], g[2] - c.p[5]]);
        return Math.hypot(q[0] - pt.u, q[1] - pt.v) > STRAY * c.p[6] / depth;
      });
      active[k] = round < 2 ? views[k].points : views[k].points.filter((_, i) => err[i] <= limit && !stray[i]);
      left += views[k].points.length - active[k].length;
      err.forEach((e, i) => { if (e <= limit) { total += e; count++; } });
    });
    seen.forEach(s => { s.length = 0; });
    active.forEach((pts, k) => pts.forEach(pt => seen[pt.id].push([k, pt.u, pt.v])));
    log(`round ${round + 1}: average picture error ${(total / count).toFixed(2)} px, ${left} readings left out`);
  }
  return { X, cams, seen: seen.map(s => s.length) };
}

function poseResiduals(p, pts, X, cx, cy) {
  const cam = { p, R: rotation(p[0], p[1], p[2]) }, out = [];
  for (const pt of pts) {
    const q = project(cam, cx, cy, X[pt.id]);
    if (!q) { out.push(100, 100); continue; }
    out.push(robust((q[0] - pt.u) / PIXEL, 6), robust((q[1] - pt.v) / PIXEL, 6));
  }
  return out;
}

/** Where the LEDs no two videos agree on should be, from their siblings:
 * between the nearest well-seen LEDs before and after it on the string,
 * the spiral's shape is bent the way those two were found bent (turned,
 * pushed in or out, raised or lowered), sliding from one to the other. */
function siblings(X, prior, count) {
  const cyl = p => [Math.atan2(p[1], p[0]), Math.hypot(p[0], p[1]), p[2]];
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const bend = i => { const m = cyl(X[i]), b = cyl(prior[i]); return [wrap(m[0] - b[0]), m[1] - b[1], m[2] - b[2]]; };
  const guide = X.map(p => p.slice());
  for (let string = 0; string < 2; string++) {
    const lo = string * N, hi = lo + N, known = [];
    for (let i = lo; i < hi; i++) if (count[i] >= 2) known.push(i);
    if (!known.length) continue;
    for (let i = lo; i < hi; i++) {
      if (count[i] >= 2) continue;
      let k = 0;
      while (k < known.length && known[k] < i) k++;
      const a = known[Math.max(0, k - 1)], b = known[Math.min(known.length - 1, k)];
      const w = a === b ? 0 : (i - a) / (b - a), ba = bend(a), bb = bend(b);
      const d = [0, 1, 2].map(c => ba[c] + (bb[c] - ba[c]) * w);
      const base = cyl(prior[i]), angle = base[0] + d[0], radius = Math.max(0, base[1] + d[1]);
      guide[i] = [radius * Math.cos(angle), radius * Math.sin(angle), base[2] + d[2]];
    }
  }
  return guide;
}

function pointResiduals(id, x, X, prior, guide, seen, cams) {
  const out = [];
  for (const [k, u, v] of seen[id]) {
    const c = cams[k], q = project(c, c.cx, c.cy, x);
    if (!q) { out.push(100, 100); continue; }
    out.push(robust((q[0] - u) / PIXEL, 6), robust((q[1] - v) / PIXEL, 6));
  }
  for (let k = 0; k < 3; k++) out.push((x[k] - prior[id][k]) / PRIOR);
  // Hidden, or seen from one side only (its depth unsure): follow the siblings.
  if (seen[id].length < 2) {
    const sure = seen[id].length ? 1.5 : 0.6;
    for (let k = 0; k < 3; k++) out.push((x[k] - guide[id][k]) / sure);
  }
  // The wire: a neighbour no farther than one spacing, usually a bit closer.
  const string = id < N ? 0 : 1;
  for (const j of [id - 1, id + 1]) {
    if (j < string * N || j >= (string + 1) * N) continue;
    const d = Math.hypot(x[0] - X[j][0], x[1] - X[j][1], x[2] - X[j][2]);
    out.push(d > WIRE ? (d - WIRE) / 0.08 : (d - WIRE) / 0.5);
  }
  // The wire bends over branches, but it does not zigzag.
  const a = id - 1, b = id + 1;
  if (a >= string * N && b < (string + 1) * N)
    for (let k = 0; k < 3; k++) out.push((x[k] - (X[a][k] + X[b][k]) / 2) / BEND);
  return out;
}

export { solve, project, rotation };

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), outAt = args.indexOf('--out');
  const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
  const views = args.map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
  const result = solve(views, m => console.log(m));
  if (out) fs.writeFileSync(out, JSON.stringify(result.X.map(p => p.map(v => +v.toFixed(3)))));
}
