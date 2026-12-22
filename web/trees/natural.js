/* Makes the layout of a decorated tree, for everybody who has not measured
 * theirs. The wire goes round a cone the way people wind it: uneven turns,
 * hung from branch to branch and sagging between them, here out at the tips,
 * there deep inside. The same settings always give the same tree.
 */
import { Random, noise } from '../effects/lib/random.js';
import { TAU, clamp } from '../effects/lib/math.js';
import { smooth } from '../effects/lib/curves.js';

/** Turns people make with a string: more LEDs, more wire. */
export const usualTurns = leds => 5 + leds / 125;

/**
 * leds       how many LEDs each string has
 * turns      times each string goes round (stacked: all of them together)
 * from       where the first LED is: 'bottom' or 'top'
 * clockwise  the way round from the first LED on, seen from above
 * stacked    one string above the other; else side by side, each over the whole tree
 * width      the tree's width at the bottom, for a height of 1
 * seed       another number, another tree
 * smooth     a perfect spiral on a cone: every turn as high as the others, and nothing left to chance
 *
 * The result is in LED spacings along the wire (the longest, if the strings
 * differ), so no two neighbours are farther apart than 1.
 */
export default function naturalTree(settings = {}) {
  const { leds = [200, 200], from = 'bottom', clockwise = false, stacked = false, width = 0.46, seed = 1, smooth = false } = settings;
  const total = leds.reduce((a, n) => a + n, 0);
  const turns = settings.turns || usualTurns(stacked ? total : total / leds.length);
  // Stacked strings are one long wire, cut in pieces.
  const wires = (stacked ? [total] : leds).map((n, k, all) => hang(n, { turns, width, seed, smooth, own: k, start: TAU * k / all.length }));
  if (from === 'top') wires.forEach(w => w.points.reverse());        // now it goes round clockwise
  const mirror = clockwise !== (from === 'top');
  const pieces = stacked ? cut(wires[0].points, leds) : wires.map(w => w.points);
  const spacing = Math.max(...wires.map(w => w.length / Math.max(1, w.points.length - 1)));
  const place = v => +(v / spacing).toFixed(smooth ? 6 : 3);
  // Its middle is where the wire goes round, not where most LEDs happen to be.
  return { ...(smooth && { trunk: [0, 0] }), strings: pieces.map(points => ({ points: points.map(([x, y, z]) => [place(x), place(mirror ? -y : y), place(z)]) })) };
}

function cut(points, leds) {
  let at = 0;
  return leds.map(n => points.slice(at, at += n));
}

/** One wire from the bottom to the tip of a tree of height 1, with `n` LEDs
 * the same length of wire apart: their places, and the wire's length. */
function hang(n, { turns, width, seed, smooth: even, own, start }) {
  const STEP = 0.02, steps = Math.ceil(TAU * turns / STEP);
  // The wire goes round almost level for a while, then climbs a branch higher.
  // Turns are nowhere equally far apart, but alike on all strings.
  const climbs = [0];
  for (let k = 0; k < steps; k++) {
    const turn = k / steps * turns;
    const pace = even ? 1 : Math.exp(1.1 * (noise(seed * 11, 1.1 * turn) - 0.5) + 2.6 * (noise(seed * 13 + own, 4.5 * turn) - 0.5));
    climbs.push(climbs[k] + pace);
  }
  const path = [], branches = even ? null : pickBranches(turns, width, Random(seed * 1009 + own)), deeper = 0.88 + 0.24 * noise(seed * 29, own + 0.5);
  let b = 0;
  for (let k = 0; k <= steps; k++) {
    const turned = TAU * turns * k / steps, a = start + turned;
    let h = even ? k / steps : 0.8 * climbs[k] / climbs[steps] + 0.2 * k / steps, r = even ? width / 2 * (1 - 0.9 * h) : coneAt(h, width);
    if (!even) {
      while (b < branches.length - 2 && turned > branches[b + 1].at) b++;
      const A = branches[b], B = branches[b + 1], u = clamp((turned - A.at) / (B.at - A.at), 0, 1), w = smooth(u);
      // No tree is quite round.
      r *= 0.9 + 0.25 * around(seed * 17, a, 3 * h);
      r *= deeper * (A.out + (B.out - A.out) * w);
      h += A.up + (B.up - A.up) * w - A.sag * 4 * u * (1 - u);
      // The wire is stiff and was never pulled tight.
      const along = 15 * turned * coneAt(h, width);
      h += 0.04 * (noise(seed * 19 + own, along) - 0.5);
      r += 0.055 * (noise(seed * 23 + own, along) - 0.5);
    }
    path.push([r * Math.cos(a), r * Math.sin(a), Math.max(0, h)]);
  }
  return spread(path, n);
}
const coneAt = (h, width) => width / 2 * (0.17 + 0.83 * clamp(1 - h, 0, 1) ** 0.95);
/** Smooth noise that meets itself after a whole turn. */
function around(seed, angle, x) {
  const u = angle / TAU - Math.floor(angle / TAU), row = k => noise(seed + 31 * (k % 5), x);
  const k = Math.floor(5 * u);
  return row(k) + (row(k + 1) - row(k)) * smooth(5 * u - k);
}

/** The branches the wire is hung on, one after another: how far round, how
 * far out on the branch, how much higher or lower than the last, and how
 * deep the wire sags behind it. */
function pickBranches(turns, width, r) {
  const list = [];
  for (let at = -0.1; ;) {
    const h = clamp(at / (TAU * turns), 0, 1), inside = r.random() < 0.27;
    const apart = clamp(r.uniform(0.07, 0.2) / coneAt(h, width), 0.25, 1.3);
    list.push({ at, out: inside ? r.uniform(0.25, 0.8) : r.uniform(0.85, 1.3), up: r.uniform(-0.018, 0.018), sag: r.uniform(0, 0.025) });
    if (at > TAU * turns) return list;
    at += apart;
  }
}

/** Puts `n` LEDs along a path, the first and the last at its ends. */
function spread(path, n) {
  const far = [0];
  for (let k = 1; k < path.length; k++) far.push(far[k - 1] + Math.hypot(...path[k].map((v, c) => v - path[k - 1][c])));
  const length = far[far.length - 1], points = [];
  let k = 1;
  for (let i = 0; i < n; i++) {
    const at = n > 1 ? length * i / (n - 1) : length / 2;
    while (k < path.length - 1 && far[k] < at) k++;
    const u = clamp((at - far[k - 1]) / (far[k] - far[k - 1] || 1), 0, 1);
    points.push(path[k].map((v, c) => path[k - 1][c] + (v - path[k - 1][c]) * u));
  }
  return { points, length };
}
