/* Where each LED sits on the tree: the measured map when there is one, else a
 * spiral from the turn counts.
 */
import { N, TAU, mod, clamp } from './math.js';
// Measured with the phone scan (scan.html): { points: [x, y, z] of 400 LEDs, both
// strings, in LED spacings }, or null before the first scan.
import LIVING_ROOM from '../../trees/living_room.js';
const MEASURED = { points: LIVING_ROOM.strings.flatMap(s => s.points) };

export const measured = MEASURED;

// Each LED: [height 0..1, angle, x, y, z in LED spacings].
// Turn lengths as counted on the tree, from the bottom up.
const TREE = { turn_leds: [38, 32, 28, 22, 33, 21, 19], min_turn_leds: 6, angle_deg: 0, pitch_leds: 3 };

function turnLengths(s) {
  const turns = s.turn_leds.map(x => Math.max(1, Math.round(x)));
  const ratio = turns.length > 1 ? turns[turns.length - 1] / turns[turns.length - 2] : 0.8;
  let sum = turns.reduce((a, b) => a + b, 0);
  while (sum < N) {
    const next = Math.max(s.min_turn_leds, Math.round(turns[turns.length - 1] * ratio));
    turns.push(next); sum += next;
  }
  const full = turns[turns.length - 1];
  turns[turns.length - 1] -= sum - N;
  return { turns, last: turns[turns.length - 1] / full, full };
}

function buildTree(s) {
  const { turns, last } = turnLengths(s);
  const total = turns.length - 1 + last;
  const full = turns.slice(0, -1).concat([Math.round(turns[turns.length - 1] / last)]);
  const out = [];
  turns.forEach((length, k) => {
    const span = k === turns.length - 1 ? last : 1;
    const radius = full[k] / TAU;
    for (let j = 0; j < length; j++) {
      const u = (j + 0.5) / length * span;
      const a = mod(TAU * u + s.angle_deg / 360 * TAU, TAU);
      out.push([(k + u) / total, a, radius * Math.cos(a), radius * Math.sin(a), (k + u) * s.pitch_leds]);
    }
  });
  out.turns = total;
  return out;
}

function fromMeasured(points) {
  const cx = points.reduce((a, p) => a + p[0], 0) / points.length, cy = points.reduce((a, p) => a + p[1], 0) / points.length;
  const z0 = Math.min(...points.map(p => p[2]));
  const P = points.map(([x, y, z]) => [x - cx, y - cy, z - z0]);
  const top = Math.max(...P.map(p => p[2]));
  return P.map(([x, y, z]) => [z / top, mod(Math.atan2(y, x), TAU), x, y, z]);
}
const measuredTree = MEASURED ? fromMeasured(MEASURED.points) : null;
// The spiral from the turn counts, measured map or not: the scan starts from it.
export const spiral = buildTree(TREE);
export const spiral2 = spiral.map(([, a, x, y, z]) => [0, a, x, y, z + TREE.pitch_leds / 2]);
export const tree = measuredTree ? measuredTree.slice(0, N) : spiral;
if (measuredTree) tree.turns = Math.max(...tree.map(L => L[4])) / TREE.pitch_leds;

// Each string has its own map; without a measured one the second runs half a turn higher, between the turns of the first.
export const ZTOP = tree.turns * TREE.pitch_leds;
export const tree2 = measuredTree ? measuredTree.slice(N) : tree.map(([, a, x, y, z]) => {
  const z2 = z + TREE.pitch_leds / 2;
  return [z2 / (ZTOP + TREE.pitch_leds / 2), a, x, y, z2];
});
export const geo = p => (p.string === 2 ? tree2 : tree);
export const onSecond = p => ({ ...p, string: 2 });
// Radius of the tree's surface at a height: a smooth average of the LEDs
// around that height, on both strings. Neighbouring LEDs sit now outside,
// now deep between the branches, so following single LEDs would throw
// everything that moves along the surface in and out from frame to frame.
const RADIUS = Array.from({ length: 101 }, (_, k) => {
  let sum = 0, weight = 0;
  for (const L of [...tree, ...tree2]) {
    const w = Math.exp(-0.5 * ((L[4] - k / 100 * ZTOP) / (0.07 * ZTOP)) ** 2);
    sum += w * Math.hypot(L[2], L[3]); weight += w;
  }
  return sum / weight;
});
export const radiusAt = z => {
  const k = clamp(z / ZTOP * 100, 0, 100), i = Math.min(99, Math.floor(k));
  return RADIUS[i] + (RADIUS[i + 1] - RADIUS[i]) * (k - i);
};
export const onSurface = (a, z, out = 0) => { const r = radiusAt(z) + out; return [r * Math.cos(a), r * Math.sin(a), z]; };

/** How far the farthest LED is from the trunk. */
export const REACH = Math.max(...tree.concat(tree2).map(L => Math.hypot(L[2], L[3])));

/** 0..399: a bulb's number over both strings. */
export const bulbId = (p, i) => (p.string === 2 ? N : 0) + i;

/** An LED's height, 0..1. */
export const heightOf = L => clamp(L[4] / ZTOP, 0, 1);

export const bothTrees = [...tree, ...tree2];
