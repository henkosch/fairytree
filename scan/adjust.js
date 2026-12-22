/* The exact part of the scan: moves all LEDs and all phones at once, until the
 * LEDs seen through the phones land where the videos saw them, and the wire
 * between them is a wire.
 *
 * It is least squares over thousands of unknowns, but an LED only has to do
 * with its two neighbours on either side and with the phones. So the LEDs are
 * a narrow band of numbers, worked off one after another, and a step takes
 * milliseconds.
 *
 * Lengths are in LED spacings along the wire, pictures in pixels.
 */
const PIXEL = 2;             // how far a reading may be off, in pixels
const TIGHT = 0.06;          // the wire does not stretch
const SLACK = 0.45;          // but it may hang through, or go round a branch
const BEND = 1.1;            // how far an LED may sit off the line between its neighbours
const SHAPE = 0.4;           // how far a piece of wire may be off the starting tree's, once that is turned along
const ROLL = 0.15, PITCH = 0.4;          // radians: phones are held more or less upright
const LENS = 0.8, LENS_OFF = 0.25;       // focal length by the picture's long side: usual for a phone, and how much it varies
const SAME_LENS = 0.03;                  // all videos come from the same phone, as a rule
const BAND = 9, CAM = 7;

/** A phone looking level from a side: its rows are right, down, forward. */
export function phone(yaw, centre, distance, focal) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { R: [s, -c, 0, 0, 0, -1, c, s, 0], C: [centre[0] - distance * c, centre[1] - distance * s, centre[2]], f: Math.log(focal) };
}
/** Where a phone sees a point: [u, v, depth] from the middle of the picture. */
export function look(cam, X, i = 0) {
  const { R, C } = cam, f = Math.exp(cam.f), a = X[i] - C[0], b = X[i + 1] - C[1], c = X[i + 2] - C[2];
  const z = R[6] * a + R[7] * b + R[8] * c;
  return [f * (R[0] * a + R[1] * b + R[2] * c) / z, f * (R[3] * a + R[4] * b + R[5] * c) / z, z];
}

/**
 * tree   { X: places [x, y, z, x, y, z, ...], shape: the starting tree's, the same way,
 *          sizes: LEDs per string, wire: the wire between two LEDs of each string }
 * cams   the phones, from phone()
 * seen   for each phone its readings: { ids, u, v }, u and v from the middle of the picture
 * spread how many pixels off a reading may be and still pull with full force
 * hold   true: the LEDs stay, only the phones move
 *
 * Changes X and cams in place; returns the cost.
 */
export function adjust(tree, cams, seen, { spread, steps, hold = false, long = 960 }) {
  const { X, shape, sizes, wire } = tree, n = X.length, K = cams.length, M = CAM * K + 1, W = M + 1;
  const A = new Float64Array(n * BAND), B = new Float64Array(n * W);          // LEDs with LEDs; LEDs with phones, and the pull on the LEDs
  const S = new Float64Array(M * W);                                           // phones with phones, and the pull on them
  const lens = { f: cams.reduce((a, c) => a + c.f, 0) / K };
  const size = Math.max(...sizes.map((_, s) => range(shape, sizes, s)));

  function build(X, cams, common, fill) {
    let cost = 0;
    if (fill) { A.fill(0); B.fill(0); S.fill(0); }
    const J = new Float64Array(3), Q = new Float64Array(CAM);
    // What the videos saw.
    cams.forEach((cam, k) => {
      const { R, C } = cam, f = Math.exp(cam.f), { ids, u, v } = seen[k];
      for (let r = 0; r < ids.length; r++) {
        const at = 3 * ids[r], a = X[at] - C[0], b = X[at + 1] - C[1], c = X[at + 2] - C[2];
        const x = R[0] * a + R[1] * b + R[2] * c, y = R[3] * a + R[4] * b + R[5] * c, z = Math.max(0.5, R[6] * a + R[7] * b + R[8] * c);
        const eu = f * x / z - u[r], ev = f * y / z - v[r], e2 = (eu * eu + ev * ev) / (spread * spread);
        // A misread number lands far off: the farther, the less it pulls.
        cost += (spread / PIXEL) ** 2 * Math.log1p(e2);
        if (!fill) continue;
        const weight = 1 / (1 + e2) / (PIXEL * PIXEL);
        for (let axis = 0; axis < 2; axis++) {
          const g = axis ? y : x, e = axis ? ev : eu, i = 3 * axis, gu = axis ? 0 : f / z, gv = axis ? f / z : 0, gz = -f * g / (z * z);
          for (let j = 0; j < 3; j++) J[j] = gu * R[j] + gv * R[3 + j] + gz * R[6 + j];
          Q[0] = -gv * z + gz * y; Q[1] = gu * z - gz * x; Q[2] = -gu * y + gv * x;
          Q[3] = -J[0]; Q[4] = -J[1]; Q[5] = -J[2]; Q[6] = f * g / z;
          if (!hold) for (let p = 0; p < 3; p++) {
            for (let q = 0; q <= p; q++) A[(at + p) * BAND + p - q] += weight * J[p] * J[q];
            const row = (at + p) * W;
            for (let q = 0; q < CAM; q++) B[row + CAM * k + q] += weight * J[p] * Q[q];
            B[row + M] -= weight * J[p] * e;
          }
          for (let p = 0; p < CAM; p++) {
            const row = (CAM * k + p) * W;
            for (let q = 0; q < CAM; q++) S[row + CAM * k + q] += weight * Q[p] * Q[q];
            S[row + M] -= weight * Q[p] * e;
          }
        }
      }
      // Held upright: the right-hand side of the picture is level, and it looks more or less level.
      cost += phonePrior(R[2], [0, R[8], -R[5]], ROLL, k, fill);
      cost += phonePrior(R[8], [R[5], -R[2], 0], PITCH, k, fill);
      const o = (cam.f - common.f) / SAME_LENS, h = 1 / (SAME_LENS * SAME_LENS), at = CAM * k + 6;
      cost += o * o;
      if (fill) { S[at * W + at] += h; S[(M - 1) * W + M - 1] += h; S[at * W + M - 1] -= h; S[(M - 1) * W + at] -= h; S[at * W + M] -= o / SAME_LENS; S[(M - 1) * W + M] += o / SAME_LENS; }
    });
    const o = (common.f - Math.log(LENS * long)) / LENS_OFF;
    cost += o * o;
    if (fill) { S[(M - 1) * W + M - 1] += 1 / LENS_OFF ** 2; S[(M - 1) * W + M] -= o / LENS_OFF; }
    if (hold) return cost;

    // The wire.
    let first = 0;
    sizes.forEach((count, string) => {
      const length = wire[string];
      for (let i = first; i < first + count; i++) {
        const at = 3 * i;
        // Loosely where the starting tree has it, so the whole does not float away.
        for (let j = 0; j < 3; j++) cost += pull(at + j, -1, -1, 1, 0, 0, X[at + j] - shape[at + j], 0.2 * size, fill);
        if (i + 1 < first + count) {
          const dx = X[at + 3] - X[at], dy = X[at + 4] - X[at + 1], dz = X[at + 5] - X[at + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
          const sigma = length * (d > length ? TIGHT : SLACK), o = (d - length) / sigma, g = [dx / d, dy / d, dz / d];
          cost += o * o;
          if (fill) for (let p = 0; p < 3; p++) {
            for (let q = 0; q < 3; q++) {
              const h = g[p] * g[q] / (sigma * sigma);
              if (q <= p) { A[(at + p) * BAND + p - q] += h; A[(at + 3 + p) * BAND + p - q] += h; }
              A[(at + 3 + p) * BAND + 3 + p - q] -= h;
            }
            B[(at + p) * W + M] += g[p] * o / sigma; B[(at + 3 + p) * W + M] -= g[p] * o / sigma;
          }
          // The starting tree's piece of wire here, turned the way this part of the tree has turned.
          const [c, s] = turned(X, shape, i, first, count), sx = shape[at + 3] - shape[at], sy = shape[at + 4] - shape[at + 1];
          const step = [c * sx - s * sy, s * sx + c * sy, shape[at + 5] - shape[at + 2]];
          for (let j = 0; j < 3; j++) cost += pull(at + 3 + j, at + j, -1, 1, -1, 0, [dx, dy, dz][j] - step[j], SHAPE * length, fill);
        }
        if (i > first && i + 1 < first + count)
          for (let j = 0; j < 3; j++) cost += pull(at + 3 + j, at + j, at - 3 + j, 0.5, -1, 0.5, (X[at + 3 + j] + X[at - 3 + j]) / 2 - X[at + j], BEND * length, fill);
      }
      first += count;
    });
    return cost;
  }
  /** A pull of phone k towards level: `value` should be 0, `turn` is how it changes with each turn of the phone. */
  function phonePrior(value, turn, sigma, k, fill) {
    const o = value / sigma;
    if (fill) for (let p = 0; p < 3; p++) {
      for (let q = 0; q < 3; q++) S[(CAM * k + p) * W + CAM * k + q] += turn[p] * turn[q] / (sigma * sigma);
      S[(CAM * k + p) * W + M] -= turn[p] * o / sigma;
    }
    return o * o;
  }
  /** Adds ((a * X[i] + b * X[j] + c * X[k] - ...) / sigma)^2, its present value being `value`; i > j > k, -1 for none. */
  function pull(i, j, k, a, b, c, value, sigma, fill) {
    const o = value / sigma;
    if (fill) {
      const h = 1 / (sigma * sigma);
      A[i * BAND] += a * a * h; B[i * W + M] -= a * o / sigma;
      if (j >= 0) { A[j * BAND] += b * b * h; A[i * BAND + i - j] += a * b * h; B[j * W + M] -= b * o / sigma; }
      if (k >= 0) { A[k * BAND] += c * c * h; A[i * BAND + i - k] += a * c * h; A[j * BAND + j - k] += b * c * h; B[k * W + M] -= c * o / sigma; }
    }
    return o * o;
  }

  let cost = build(X, cams, lens, true), damping = 1e-3;
  for (let step = 0; step < steps; step++) {
    let better = false;
    const A0 = A.slice(), B0 = B.slice(), S0 = S.slice();
    for (let tries = 0; tries < 8 && !better; tries++) {
      if (tries) { A.set(A0); B.set(B0); S.set(S0); }
      const change = solveStep(damping);
      if (!change) { damping = Math.max(1e-6, damping * 10); continue; }
      const { points, phones } = change;
      const next = hold ? X : X.map((x, i) => x + points[i]);
      const nextCams = cams.map((cam, k) => moveCam(cam, phones, CAM * k)), nextLens = { f: lens.f + phones[M - 1] };
      const c = build(next, nextCams, nextLens, false);
      if (c < cost) {
        better = cost - c > 1e-4 * cost;
        if (!hold) X.set(next);
        nextCams.forEach((cam, k) => { Object.assign(cams[k], cam); }); lens.f = nextLens.f;
        damping = Math.max(1e-7, damping / 5);
        if (!better) return c;
        cost = c;
      } else damping *= 10;
    }
    if (!better) break;
    if (step + 1 < steps) cost = build(X, cams, lens, true);
  }
  return cost;

  /** One step: works off the LEDs, solves for the phones, then goes back to the LEDs. */
  function solveStep(damping) {
    if (!hold) {
      for (let i = 0; i < n; i++) A[i * BAND] *= 1 + damping;
      for (let i = 0; i < n; i++) {
        for (let j = Math.max(0, i - BAND + 1); j <= i; j++) {
          let sum = A[i * BAND + i - j];
          for (let k = Math.max(0, i - BAND + 1, j - BAND + 1); k < j; k++) sum -= A[i * BAND + i - k] * A[j * BAND + j - k];
          if (i === j) { if (sum <= 0) return null; A[i * BAND] = Math.sqrt(sum); } else A[i * BAND + i - j] = sum / A[j * BAND];
        }
        const row = i * W;
        for (let k = Math.max(0, i - BAND + 1); k < i; k++) {
          const l = A[i * BAND + i - k], from = k * W;
          if (l) for (let q = 0; q < W; q++) B[row + q] -= l * B[from + q];
        }
        const d = 1 / A[i * BAND];
        for (let q = 0; q < W; q++) B[row + q] *= d;
        for (let p = 0; p < M; p++) { const b = B[row + p]; if (b) for (let q = 0; q < W; q++) S[p * W + q] -= b * B[row + q]; }
      }
    }
    for (let p = 0; p < M; p++) S[p * W + p] = S[p * W + p] * (1 + damping) + 1e-9;
    const phones = gauss(S, M);
    if (!phones) return null;
    if (hold) return { phones };
    const points = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = B[i * W + M];
      for (let q = 0; q < M; q++) sum -= B[i * W + q] * phones[q];
      for (let k = i + 1; k < Math.min(n, i + BAND); k++) sum -= A[k * BAND + k - i] * points[k];
      points[i] = sum / A[i * BAND];
    }
    return { points, phones };
  }
}

function range(shape, sizes, s) {
  const first = 3 * sizes.slice(0, s).reduce((a, n) => a + n, 0);
  let lo = Infinity, hi = -Infinity;
  for (let i = first + 2; i < first + 3 * sizes[s]; i += 3) { lo = Math.min(lo, shape[i]); hi = Math.max(hi, shape[i]); }
  return Math.max(3, hi - lo);
}
/** How far the wire around LED i is turned about the trunk against the starting tree: [cos, sin]. */
function turned(X, shape, i, first, count) {
  let c = 0, s = 0;
  for (let j = Math.max(first, i - 3); j < Math.min(first + count, i + 5); j++) {
    const a = 3 * j;
    c += X[a] * shape[a] + X[a + 1] * shape[a + 1]; s += X[a + 1] * shape[a] - X[a] * shape[a + 1];
  }
  const l = Math.hypot(c, s) || 1;
  return [c / l, s / l];
}
function moveCam(cam, d, at) {
  const [a, b, c] = [d[at], d[at + 1], d[at + 2]], angle = Math.hypot(a, b, c);
  let { R } = cam;
  if (angle > 1e-12) {
    const x = a / angle, y = b / angle, z = c / angle, C = Math.cos(angle), S = Math.sin(angle), t = 1 - C;
    const T = [C + x * x * t, x * y * t - z * S, x * z * t + y * S, x * y * t + z * S, C + y * y * t, y * z * t - x * S, x * z * t - y * S, y * z * t + x * S, C + z * z * t];
    R = [0, 1, 2].flatMap(r => [0, 1, 2].map(q => T[3 * r] * cam.R[q] + T[3 * r + 1] * cam.R[3 + q] + T[3 * r + 2] * cam.R[6 + q]));
  }
  return { R, C: cam.C.map((v, k) => v + d[at + 3 + k]), f: cam.f + d[at + 6] };
}
/** Solves the M equations in S, whose last column is the right-hand side. */
function gauss(S, M) {
  const W = M + 1;
  for (let c = 0; c < M; c++) {
    let p = c;
    for (let r = c + 1; r < M; r++) if (Math.abs(S[r * W + c]) > Math.abs(S[p * W + c])) p = r;
    if (Math.abs(S[p * W + c]) < 1e-14) return null;
    if (p !== c) for (let k = c; k < W; k++) { const t = S[c * W + k]; S[c * W + k] = S[p * W + k]; S[p * W + k] = t; }
    for (let r = c + 1; r < M; r++) {
      const l = S[r * W + c] / S[c * W + c];
      if (l) for (let k = c; k < W; k++) S[r * W + k] -= l * S[c * W + k];
    }
  }
  const x = new Float64Array(M);
  for (let r = M - 1; r >= 0; r--) { let sum = S[r * W + M]; for (let k = r + 1; k < M; k++) sum -= S[r * W + k] * x[k]; x[r] = sum / S[r * W + r]; }
  return x;
}
