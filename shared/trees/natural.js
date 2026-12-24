/* Makes the layout of a decorated tree, for everybody who has not measured
 * theirs. The wire goes round a cone the way people wind it: uneven turns,
 * hung from branch to branch and sagging between them, here out at the tips,
 * there deep inside. The same settings always give the same tree.
 */
import { Random, noise } from '../../effects/lib/random.js';
import { TAU, clamp } from '../../effects/lib/math.js';
import { smooth } from '../../effects/lib/curves.js';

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
  const { leds = [200, 200], from = 'bottom', clockwise = false, stacked = false, width = 0.46, seed = 1 } = settings;
  const isPerfect = settings.smooth ?? false, total = leds.reduce((sum, n) => sum + n, 0);
  const turns = settings.turns || usualTurns(stacked ? total : total / leds.length);
  // Stacked strings are one long wire, cut in pieces.
  const lengths = stacked ? [total] : leds;
  const wires = lengths.map((n, own) =>
    hang(n, { turns, width, seed, isPerfect, own, start: TAU * own / lengths.length }));
  if (from === 'top') wires.forEach(wire => wire.points.reverse());        // now it goes round clockwise
  const mirrored = clockwise !== (from === 'top') ? -1 : 1;
  const pieces = stacked ? cut(wires[0].points, leds) : wires.map(wire => wire.points);
  const spacing = Math.max(...wires.map(wire => wire.length / Math.max(1, wire.points.length - 1)));
  const place = v => +(v / spacing).toFixed(isPerfect ? 6 : 3);
  const placed = points => points.map(([x, y, z]) => [place(x), place(mirrored * y), place(z)]);
  const strings = pieces.map(points => ({ points: placed(points) }));
  // Its middle is where the wire goes round, not where most LEDs happen to be.
  return isPerfect ? { trunk: [0, 0], strings } : { strings };
}
function cut(points, lengths) {
  let at = 0;
  return lengths.map(n => points.slice(at, at += n));
}

/** One wire from the bottom to the tip of a tree of height 1, with `n` LEDs
 * the same length of wire apart: their places, and the wire's length. */
function hang(n, { turns, width, seed, isPerfect, own, start }) {
  const STEP = 0.02, steps = Math.ceil(TAU * turns / STEP);
  const hung = isPerfect ? null : hangingLoosely(turns, steps, width, seed, own);
  const path = Array.from({ length: steps + 1 }, (_, k) => {
    const share = k / steps, turned = TAU * turns * k / steps, angle = start + turned;
    const { height, radius } = hung ? hung(k, turned, angle) : { height: share, radius: width / 2 * (1 - 0.9 * share) };
    return [radius * Math.cos(angle), radius * Math.sin(angle), Math.max(0, height)];
  });
  return spread(path, n);
}
/** How people hang a wire: for step k of it, in order, its height and how far from the trunk it is. */
function hangingLoosely(turns, steps, width, seed, own) {
  const climbed = climbing(turns, steps, seed, own), branches = pickBranches(turns, width, Random(seed * 1009 + own));
  const deeper = 0.88 + 0.24 * noise(seed * 29, own + 0.5);
  let b = 0;
  return (k, turned, angle) => {
    while (b < branches.length - 2 && turned > branches[b + 1].at) b++;
    const last = branches[b], next = branches[b + 1];
    const share = clamp((turned - last.at) / (next.at - last.at), 0, 1), way = smooth(share);
    let height = 0.8 * climbed[k] / climbed[steps] + 0.2 * k / steps, radius = coneAt(height, width);
    // No tree is quite round.
    radius *= 0.9 + 0.25 * around(seed * 17, angle, 3 * height);
    radius *= deeper * (last.out + (next.out - last.out) * way);
    height += last.up + (next.up - last.up) * way - last.sag * 4 * share * (1 - share);
    // The wire is stiff and was never pulled tight.
    const along = 15 * turned * coneAt(height, width);
    height += 0.04 * (noise(seed * 19 + own, along) - 0.5);
    radius += 0.055 * (noise(seed * 23 + own, along) - 0.5);
    return { height, radius };
  };
}
/** The wire goes round almost level for a while, then climbs a branch higher: how far
 * it has climbed at each step. Turns are nowhere equally far apart, but alike on all strings. */
function climbing(turns, steps, seed, own) {
  const climbed = [0];
  for (let k = 0; k < steps; k++) {
    const turn = k / steps * turns;
    const alike = 1.1 * (noise(seed * 11, 1.1 * turn) - 0.5), itsOwn = 2.6 * (noise(seed * 13 + own, 4.5 * turn) - 0.5);
    climbed.push(climbed[k] + Math.exp(alike + itsOwn));
  }
  return climbed;
}
const coneAt = (height, width) => width / 2 * (0.17 + 0.83 * clamp(1 - height, 0, 1) ** 0.95);
/** Smooth noise that meets itself after a whole turn. */
function around(seed, angle, x) {
  const share = angle / TAU - Math.floor(angle / TAU), row = k => noise(seed + 31 * (k % 5), x);
  const k = Math.floor(5 * share);
  return row(k) + (row(k + 1) - row(k)) * smooth(5 * share - k);
}

/** The branches the wire is hung on, one after another: `at` how far round, how
 * far `out` on the branch, how much higher or lower than the last (`up`), and how
 * deep the wire sags behind it. */
function pickBranches(turns, width, chance) {
  const list = [];
  for (let at = -0.1; ;) {
    const height = clamp(at / (TAU * turns), 0, 1), isInside = chance.random() < 0.27;
    const apart = clamp(chance.uniform(0.07, 0.2) / coneAt(height, width), 0.25, 1.3);
    const out = isInside ? chance.uniform(0.25, 0.8) : chance.uniform(0.85, 1.3);
    list.push({ at, out, up: chance.uniform(-0.018, 0.018), sag: chance.uniform(0, 0.025) });
    if (at > TAU * turns) return list;
    at += apart;
  }
}

/** Puts `n` LEDs along a path, the first and the last at its ends. */
function spread(path, n) {
  const walked = [0];
  for (let k = 1; k < path.length; k++) {
    const step = path[k].map((v, axis) => v - path[k - 1][axis]);
    walked.push(walked[k - 1] + Math.hypot(...step));
  }
  const length = walked.at(-1), points = [];
  let k = 1;
  for (let i = 0; i < n; i++) {
    const at = n > 1 ? length * i / (n - 1) : length / 2;
    while (k < path.length - 1 && walked[k] < at) k++;
    const share = clamp((at - walked[k - 1]) / (walked[k] - walked[k - 1] || 1), 0, 1), before = path[k - 1];
    points.push(path[k].map((v, axis) => before[axis] + (v - before[axis]) * share));
  }
  return { points, length };
}
