/* Works out where each LED is in the room from several decoded views.
 *
 *   node scan/solve.js 200,200 VIEW.json VIEW.json ... [--out LAYOUT.json]
 *
 * It starts from trees wound in many ways (start.js), lets the likeliest of
 * them settle on what the videos saw (adjust.js), and goes on with the one that
 * fits best.
 *
 * A picture of a tree and the picture of its mirror image from the other side
 * are nearly the same. Two things tell them apart: what is near is a little
 * larger, and lights in front are seen more often than those behind the
 * branches. The best tree wound the other way is therefore always worked out
 * too, and if the two cannot be told apart, the result says so.
 */
import fs from 'node:fs';
import { adjust, look, phone } from './adjust.js';
import { enough, quantile, startingTrees } from './start.js';

const FITS = 6;              // pixels: a reading this close to its LED is believed
const APART = 10 * Math.PI / 180;        // videos from places closer than this, seen from the LED, are one direction
const AGREE = 0.5;           // the part of the readings that must fit the map
const STRAINED = 5;          // and for each reading so much bending and stretching of the wire; 1 to 3 is usual
const FRONT = Math.PI / 4;   // the page looks at the tree from here, so the middle of the videos goes here

/**
 * sizes: LEDs on each string; hints: { turns, clockwise }, what the person knows.
 * Null if the views are not enough for anything, else
 *   layout    where the LEDs are
 *   seen      from how many directions each LED was really seen: the same place twice counts once
 *   poor      true if the videos do not really fit together: then it is not much more than a guess
 *   sides     where each video was taken from: angles around the trunk, more is further
 *             to the right as one faces the tree; null for a useless one
 *   error     the usual distance between a reading and its LED, in pixels
 *   turns, clockwise   how the wire goes round
 *   other     the same for its mirror image, if that fits as well. Then the hint decides which is which
 */
export function solve(views, { sizes, hints = {}, progress = () => {}, log = () => {} }) {
  const few = enough(sizes.reduce((a, n) => a + n, 0));
  const used = views.filter(v => v.points.length >= few), starts = startingTrees(used, sizes, hints);
  if (!starts.length) return null;
  progress(0.15);

  const likely = [false, true].flatMap(clockwise => starts.filter(s => s.clockwise === clockwise).slice(0, 3));
  const seen = used.map(v => readings(v, v.points));
  function settle(start) {
    const t = { ...start, tree: { X: start.points.slice(), shape: start.points, sizes, wire: start.wire } };
    adjust(t.tree, t.cams, seen, { spread: 60, steps: 12, hold: true });
    adjust(t.tree, t.cams, seen, { spread: 40, steps: 6 });
    const cost = adjust(t.tree, t.cams, seen, { spread: 12, steps: 8 });
    log(`${start.turns} turns ${start.clockwise ? 'clockwise' : 'anticlockwise'}: ${cost.toFixed(0)}`);
    // A short string may have turned round on the way.
    return { ...t, cost, clockwise: rounds(t.tree.X, sizes) < 0 };
  }
  const settled = likely.map((start, i) => { progress(0.15 + 0.55 * i / likely.length); return settle(start); }).sort((a, b) => a.cost - b.cost);

  const first = finish(settled[0], used), isOther = t => !!t && t.clockwise !== first.clockwise;
  let mirror = settled.find(isOther);
  mirror &&= finish(mirror, used);
  if (!isOther(mirror)) mirror = finish(settle(mirrored(first)), used);
  const pair = [first, mirror].filter(t => t === first || isOther(t));
  for (const t of pair) log(`${t.clockwise ? 'clockwise' : 'anticlockwise'}: ${t.cost.toFixed(0)}, ${Math.round(100 * t.front)}% of the lights seen are in front, ${t.error.toFixed(2)} px off, ${Math.round(100 * t.agree)}% of the readings fit, strain ${(t.cost / Math.max(1, t.seen.reduce((a, n) => a + n, 0))).toFixed(1)}`);
  // How much more likely one is than the other, by both signs together.
  const evidence = t => 25 * Math.log(t.front / (1 - t.front)) - t.cost / 40;
  pair.sort((a, b) => evidence(b) - evidence(a));
  const unsure = pair.length > 1 && evidence(pair[0]) - evidence(pair[1]) < 8;
  if (unsure && pair[1].clockwise === hints.clockwise) pair.reverse();

  const [best, other] = pair.map(t => {
    const sides = views.map(v => t.sides[used.indexOf(v)] ?? null);
    return { layout: t.layout, seen: t.seen, poor: t.poor, sides, error: t.error, turns: +Math.abs(rounds(t.tree.X, sizes)).toFixed(1), clockwise: t.clockwise };
  });
  progress(1);
  return { ...best, other: unsure ? other : null };
}

const readings = (view, points) => ({
  ids: points.map(p => p.id), u: points.map(p => p.u - view.width / 2), v: points.map(p => p.v - view.height / 2),
});
/** How far a reading is from where the phone should see its LED, in pixels. */
function off({ tree, cams }, view, k, { id, u, v }) {
  const [x, y, depth] = look(cams[k], tree.X, 3 * id);
  return depth > 0 ? Math.hypot(x + view.width / 2 - u, y + view.height / 2 - v) : Infinity;
}

/** The last steps for a tree that has settled: exact, and with the lights whose number was not clear before. */
function finish(t, views) {
  const { tree, cams } = t;
  adjust(tree, cams, views.map(v => readings(v, v.points)), { spread: 5, steps: 12 });
  // An unclear light belongs to the LED that should be right there, if there is one.
  const believed = views.map((view, k) => {
    const read = new Map();
    for (const p of view.points) if (off(t, view, k, p) < 2 * FITS) read.set(p.id, p);
    for (const { u, v, ids } of view.maybe) for (const id of ids) if (!read.has(id) && off(t, view, k, { id, u, v }) < FITS) read.set(id, { id, u, v });
    return [...read.values()];
  });
  const cost = adjust(tree, cams, views.map((v, k) => readings(v, believed[k])), { spread: 4, steps: 12 });

  const { X, sizes } = tree, count = X.length / 3, [x0, y0] = [0, 1].map(c => { let sum = 0; for (let i = 0; i < count; i++) sum += X[3 * i + c]; return sum / count; });
  const from = Array.from({ length: count }, () => []), errors = [];
  let front = 0;
  believed.forEach((points, k) => points.forEach(p => {
    const error = off(t, views[k], k, p), { C } = cams[k];
    if (error > FITS) return;
    errors.push(error);
    const way = C.map((v, c) => v - X[3 * p.id + c]), length = Math.hypot(...way), to = way.map(v => v / length);
    if (from[p.id].every(other => to[0] * other[0] + to[1] * other[1] + to[2] * other[2] < Math.cos(APART))) from[p.id].push(to);
    if ((X[3 * p.id] - x0) * (C[0] - x0) + (X[3 * p.id + 1] - y0) * (C[1] - y0) > 0) front++;
  }));
  // Only what was read for sure can speak against the map: unclear lights were chosen to fit.
  const agree = views.reduce((sum, view, k) => sum + view.points.filter(p => off(t, view, k, p) <= FITS).length, 0) / views.reduce((sum, v) => sum + v.points.length, 0);
  // One video alone leaves the wire much freedom: there it is only the readings that count.
  const poor = !(agree > AGREE && (views.length === 1 || cost < STRAINED * (errors.length + 10)));
  return { ...t, cost, clockwise: rounds(X, sizes) < 0, seen: from.map(list => list.length), poor, agree, error: errors.length ? quantile(errors, 0.5) : Infinity, front: (front + 1) / (errors.length + 2), ...upright(X, sizes, cams, x0, y0) };
}

/** The layout with the trunk in the middle, the lowest LED on the floor, and the side it was filmed from in front. */
function upright(X, sizes, cams, x0, y0) {
  let z0 = Infinity, at = 0;
  for (let i = 2; i < X.length; i += 3) z0 = Math.min(z0, X[i]);
  const from = cams.map(({ C }) => Math.atan2(C[1] - y0, C[0] - x0)), sum = of => from.reduce((s, a) => s + of(a), 0);
  const turn = FRONT - Math.atan2(sum(Math.sin), sum(Math.cos)), c = Math.cos(turn), s = Math.sin(turn);
  const strings = sizes.map(count => ({ points: Array.from({ length: count }, () => {
    const x = X[at] - x0, y = X[at + 1] - y0, z = X[at + 2] - z0;
    at += 3;
    return [c * x - s * y, s * x + c * y, z].map(v => +v.toFixed(3));
  }) }));
  return { layout: { strings }, sides: from.map(a => FRONT + Math.atan2(Math.sin(a + turn - FRONT), Math.cos(a + turn - FRONT))) };
}
/** How many times the strings go round, on average; below 0 clockwise, seen from above. */
function rounds(X, sizes) {
  let sum = 0, at = 0, x0 = 0, y0 = 0;
  for (let i = 0; i < X.length; i += 3) { x0 += 3 * X[i] / X.length; y0 += 3 * X[i + 1] / X.length; }
  for (const count of sizes) {
    for (let i = at + 1; i < at + count; i++) {
      const [a, b, x, y] = [X[3 * i - 3] - x0, X[3 * i - 2] - y0, X[3 * i] - x0, X[3 * i + 1] - y0];
      sum += Math.atan2(a * y - b * x, a * x + b * y);
    }
    at += count;
  }
  return sum / (2 * Math.PI) / sizes.length;
}
/** The start for the tree that looks the same from everywhere, but wound the other way: front and back change places. */
function mirrored({ tree, cams, turns }) {
  const flip = X => X.map((v, i) => (i % 3 === 0 ? -v : v));
  return { points: flip(tree.X), wire: tree.wire, turns, cams: cams.map(({ C, f }) => phone(Math.atan2(C[1], -C[0]), [0, 0, C[2]], Math.hypot(C[0], C[1]), Math.exp(f))) };
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), outAt = args.indexOf('--out'), out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
  const sizes = args.shift().split(',').map(Number), began = Date.now();
  const result = solve(args.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), { sizes, log: m => console.log(m) });
  if (!result) console.log('not enough to go by');
  else console.log(`${((Date.now() - began) / 1000).toFixed(1)} s, ${result.turns} turns ${result.clockwise ? 'clockwise' : 'anticlockwise'}${result.other ? ', or its mirror image' : ''}`);
  if (out && result) fs.writeFileSync(out, JSON.stringify(result.layout));
}
