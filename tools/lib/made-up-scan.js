/* Made-up scans of a known tree, to see how close the solver gets: phones
 * around the tree, and what a video from there would tell. Without any video:
 * tools/check-scan.js makes those too.
 */
import { Random } from '../../web/effects/lib/random.js';
import { look, phone } from '../../scan/adjust.js';

export const WIDTH = 540,
  HEIGHT = 960;

/** Phones held by hand around a tree: from these sides (degrees), so many tree heights away. */
export function phonesAround(layout, sides, { away = 1.6, seed = 1 } = {}) {
  const r = Random(seed);
  const all = layout.strings.flatMap(s => s.points);
  const high = Math.max(...all.map(p => p[2]));
  const wide = 2 * Math.max(...all.map(p => Math.hypot(p[0], p[1])));
  const size = Math.max(high, wide * 1.2);
  return sides.map(deg => {
    const side = (deg * Math.PI) / 180 + r.uniform(-0.08, 0.08);
    const far = size * away * r.uniform(0.9, 1.15);
    const cam = phone(
      side + Math.PI,
      [r.uniform(-0.04, 0.04) * size, r.uniform(-0.04, 0.04) * size, high * r.uniform(0.45, 0.8)],
      far,
      0.76 * HEIGHT,
    );
    return tip(cam, r.uniform(-0.06, 0.06), high, far);
  });
}
/** Tilted a little, and looking at the middle of the tree. */
function tip(cam, roll, high, far) {
  const down = Math.atan2(cam.C[2] - high / 2, far);
  const c = Math.cos(down);
  const s = Math.sin(down);
  const R = cam.R;
  // Looking down turns the forward and down rows, rolling the right and down rows.
  const right = R.slice(0, 3);
  const below = R.slice(3, 6).map((v, k) => c * v - s * R[6 + k]);
  const ahead = R.slice(6).map((v, k) => c * v + s * R[3 + k]);
  const C = Math.cos(roll);
  const S = Math.sin(roll);
  return {
    ...cam,
    R: [...right.map((v, k) => C * v + S * below[k]), ...below.map((v, k) => C * v - S * right[k]), ...ahead],
  };
}

/** Which LEDs a phone sees: most in front, few of those behind the branches. */
export function visible(layout, cam, r, { front = 0.85, behind = 0.22 } = {}) {
  return layout.strings
    .flatMap(s => s.points)
    .map(([x, y]) => {
      const l = Math.hypot(x, y) || 1;
      const d = Math.hypot(cam.C[0], cam.C[1]);
      return r.random() < ((x * cam.C[0] + y * cam.C[1]) / (l * d) > -0.15 ? front : behind);
    });
}

/** What decode.js would read from a video: places a little off, and some wrong numbers. */
export function viewOf(layout, cam, { seed = 1, noise = 0.8, wrong = 0.03, ...see } = {}) {
  const r = Random(seed * 77 + 5);
  const all = layout.strings.flatMap(s => s.points);
  const X = all.flat();
  const points = [];
  visible(layout, cam, r, see).forEach((lit, i) => {
    if (!lit) return;
    const [u, v] = look(cam, X, 3 * i);
    const jitter = () => noise * (r.uniform(-1, 1) + r.uniform(-1, 1) + r.uniform(-1, 1));
    const p = {
      id: r.random() < wrong ? r.randrange(all.length) : i,
      u: u + WIDTH / 2 + jitter(),
      v: v + HEIGHT / 2 + jitter(),
    };
    if (p.u >= 0 && p.v >= 0 && p.u < WIDTH && p.v < HEIGHT) points.push(p);
  });
  const once = new Map(points.map(p => [p.id, p]));
  return {
    leds: all.length,
    width: WIDTH,
    height: HEIGHT,
    cycles: 3,
    points: [...once.values()].sort((a, b) => a.id - b.id),
    maybe: [],
    shake: 0.1,
    lost: 0,
    room: 10,
  };
}

/** How far a layout is from the true one, in LED spacings of the true one, once it is
 * turned, moved and scaled onto it: { median, most (90%), scale, each }. */
export function compare(layout, truth) {
  const A = layout.strings.flatMap(s => s.points);
  const B = truth.strings.flatMap(s => s.points);
  const n = B.length;
  let away = [];
  let scale = 1;
  let keep = B.map(() => true);
  // Twice: the second time without the ones that are far off, which would pull all the others along.
  for (let round = 0; round < 3; round++) {
    const mean = P =>
      [0, 1, 2].map(k => P.reduce((s, p, i) => s + (keep[i] ? p[k] : 0), 0) / keep.filter(Boolean).length);
    const ma = mean(A);
    const mb = mean(B);
    let c = 0;
    let s = 0;
    let z = 0;
    let q = 0;
    A.forEach((p, i) => {
      if (!keep[i]) return;
      const [x, y, h] = p.map((v, k) => v - ma[k]);
      const [X, Y, H] = B[i].map((v, k) => v - mb[k]);
      c += x * X + y * Y;
      s += x * Y - y * X;
      z += h * H;
      q += x * x + y * y + h * h;
    });
    const l = Math.hypot(c, s) || 1;
    c /= l;
    s /= l;
    scale = (l + z) / q;
    away = A.map((p, i) => {
      const [x, y, h] = p.map((v, k) => v - ma[k]);
      return Math.hypot(
        scale * (c * x - s * y) + mb[0] - B[i][0],
        scale * (s * x + c * y) + mb[1] - B[i][1],
        scale * h + mb[2] - B[i][2],
      );
    });
    const limit = 3 * [...away].sort((a, b) => a - b)[n >> 1];
    keep = away.map(d => d <= limit);
  }
  const gaps = truth.strings
    .flatMap(s => s.points.slice(1).map((p, i) => Math.hypot(...p.map((v, k) => v - s.points[i][k]))))
    .sort((a, b) => a - b);
  const unit = gaps[gaps.length >> 1] || 1;
  const each = away.map(d => d / unit);
  const sorted = [...each].sort((a, b) => a - b);
  return { median: sorted[n >> 1], most: sorted[Math.floor(0.9 * (n - 1))], scale, each };
}

/** Trees as different as people's: the settings of web/trees/natural.js, and where the videos are taken from. */
export const TREES = {
  '2x200, as ours': { tree: { leds: [200, 200], turns: 7.5, seed: 21 }, sides: [-60, -20, 25, 60] },
  '1x100, few turns': { tree: { leds: [100], turns: 4, seed: 22 }, sides: [-50, 0, 50] },
  '3x100 from the top': { tree: { leds: [100, 100, 100], turns: 5, from: 'top', seed: 23 }, sides: [-60, -20, 20, 60] },
  '1x500, dense': { tree: { leds: [500], turns: 14, seed: 24, clockwise: true }, sides: [-60, -20, 20, 60] },
  '2x150 stacked': {
    tree: { leds: [150, 150], stacked: true, turns: 11, seed: 25, clockwise: true },
    sides: [-55, -15, 30, 65],
  },
  '1x50, wide': { tree: { leds: [50], turns: 3, seed: 26, width: 0.8 }, sides: [-45, 10, 60] },
  '2x500, tall': {
    tree: { leds: [500, 500], turns: 13, seed: 27, width: 0.36, from: 'top', clockwise: true },
    sides: [-70, -35, 0, 35, 70],
  },
};
