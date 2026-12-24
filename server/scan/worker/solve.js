/* Works out where each LED is in the room from several decoded views.
 *
 *   node server/scan/worker/solve.js 200,200 VIEW.json VIEW.json ... [--out LAYOUT.json]
 *
 * It starts from trees wound in many ways (first-guess.js), lets the likeliest of
 * them settle on what the videos saw (bundle-adjustment.js), and goes on with the one that
 * fits best.
 *
 * A picture of a tree and the picture of its mirror image from the other side
 * are nearly the same. Two things tell them apart: what is near is a little
 * larger, and lights in front are seen more often than those behind the
 * branches. The best tree wound the other way is therefore always worked out
 * too, and if the two cannot be told apart, the result says so.
 */
import fs from 'node:fs';
import { adjust } from './bundle-adjustment.js';
import { look, phone } from './camera.js';
import { enough, quantile, startingTrees } from './first-guess.js';

const FITS = 6;              // pixels: a reading this close to its LED is believed
const APART = 10 * Math.PI / 180;        // videos from places closer than this, seen from the LED, are one direction
const AGREE = 0.5;           // the part of the readings that must fit the map
const STRAINED = 5;          // and for each reading so much bending and stretching of the wire; 1 to 3 is usual
const FRONT = Math.PI / 4;   // the page looks at the tree from here, so the middle of the videos goes here
const STARTS_EACH_WAY = 3;   // so many starting trees may settle, clockwise and anticlockwise
const SURE = 8;              // so much more evidence decides between a tree and its mirror image
/** How the work goes on: the starting trees are done at 15%, those that settle at 70%. */
const PROGRESS = { started: 0.15, settling: 0.55 };

const sum = list => list.reduce((total, value) => total + value, 0);
const wayRound = clockwise => (clockwise ? 'clockwise' : 'anticlockwise');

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
  const few = enough(sum(sizes)), used = views.filter(view => view.points.length >= few);
  const starts = startingTrees(used, sizes, hints);
  if (!starts.length) return null;
  progress(PROGRESS.started);

  const likeliest = clockwise => starts.filter(start => start.clockwise === clockwise).slice(0, STARTS_EACH_WAY);
  const likely = [...likeliest(false), ...likeliest(true)];
  const settled = likely.map((start, i) => {
    progress(PROGRESS.started + PROGRESS.settling * i / likely.length);
    return settle(start, used, sizes, log);
  });
  settled.sort((a, b) => a.cost - b.cost);

  const { best, other } = choose(withMirrorImage(settled, used, sizes, log), hints, log);
  const told = tree => ({
    layout: tree.layout,
    seen: tree.seen,
    poor: tree.poor,
    sides: views.map(view => tree.sides[used.indexOf(view)] ?? null),
    error: tree.error,
    turns: Number(Math.abs(turnsOf(tree.tree.X, sizes)).toFixed(1)),
    clockwise: tree.clockwise,
  });
  progress(1);
  return { ...told(best), other: other ? told(other) : null };
}

/** What a view has read, as bundle-adjustment.js wants it: from the middle of the picture. */
const readings = (view, points) => ({
  ids: points.map(p => p.id),
  u: points.map(p => p.u - view.width / 2),
  v: points.map(p => p.v - view.height / 2),
});

/** A starting tree, moved until it fits: first only the phones, then all, more and more exactly. */
function settle(start, views, sizes, log) {
  const tree = { X: start.points.slice(), shape: start.points, sizes, wire: start.wire };
  const seen = views.map(view => readings(view, view.points));
  adjust(tree, start.cams, seen, { spread: 60, steps: 12, hold: true });
  adjust(tree, start.cams, seen, { spread: 40, steps: 6 });
  const cost = adjust(tree, start.cams, seen, { spread: 12, steps: 8 });
  log(`${start.turns} turns ${wayRound(start.clockwise)}: ${cost.toFixed(0)}`);
  // A short string may have turned round on the way.
  return { ...start, tree, cost, clockwise: turnsOf(tree.X, sizes) < 0 };
}

/** The best tree, and the best one that is wound the other way, if there is any. */
function withMirrorImage(settled, views, sizes, log) {
  const first = finish(settled[0], views);
  const isOther = tree => tree.clockwise !== first.clockwise;
  const candidate = settled.find(isOther);
  if (candidate) {
    const mirror = finish(candidate, views);
    if (isOther(mirror)) return [first, mirror];
  }
  const mirror = finish(settle(mirrored(first), views, sizes, log), views);
  return isOther(mirror) ? [first, mirror] : [first];
}

/** Which of the two it is, and the `other` one if nobody can tell. */
function choose(pair, hints, log) {
  for (const tree of pair) log(describe(tree));
  // How likely each one is, by both signs together.
  const evidence = ({ front, cost }) => 25 * Math.log(front / (1 - front)) - cost / 40;
  const [best, other] = [...pair].sort((a, b) => evidence(b) - evidence(a));
  if (!other || evidence(best) - evidence(other) >= SURE) return { best, other: null };
  return other.clockwise === hints.clockwise ? { best: other, other: best } : { best, other };
}
function describe({ clockwise, cost, front, error, agree, seen }) {
  const percent = part => `${Math.round(100 * part)}%`, strain = cost / Math.max(1, sum(seen));
  return `${wayRound(clockwise)}: ${cost.toFixed(0)}, ${percent(front)} of the lights seen are in front, `
    + `${error.toFixed(2)} px off, ${percent(agree)} of the readings fit, strain ${strain.toFixed(1)}`;
}

/** How far a reading is from where phone `k` should see its LED, in pixels. */
function distance({ tree, cams }, view, k, { id, u, v }) {
  const [x, y, ahead] = look(cams[k], tree.X, 3 * id);
  return ahead > 0 ? Math.hypot(x + view.width / 2 - u, y + view.height / 2 - v) : Infinity;
}

/** The last steps for a tree that has settled: exact, and with the lights whose number was not clear before. */
function finish(settled, views) {
  const { tree, cams } = settled, { X, sizes } = tree;
  adjust(tree, cams, views.map(view => readings(view, view.points)), { spread: 5, steps: 12 });
  const believed = views.map((view, k) => believable(settled, view, k));
  const cost = adjust(tree, cams, views.map((view, k) => readings(view, believed[k])), { spread: 4, steps: 12 });

  const trunk = [0, 1].map(axis => meanOf(X, axis));
  const { seen, errors, front } = whatFits(settled, views, believed, trunk);
  // Only what was read for sure can speak against the map: unclear lights were chosen to fit.
  const agreeing = views.map((view, k) => view.points.filter(p => distance(settled, view, k, p) <= FITS).length);
  const agree = sum(agreeing) / sum(views.map(view => view.points.length));
  // One video alone leaves the wire much freedom: there it is only the readings that count.
  const strained = views.length > 1 && cost >= STRAINED * (errors.length + 10);
  return {
    ...settled,
    cost,
    clockwise: turnsOf(X, sizes) < 0,
    seen,
    poor: agree <= AGREE || strained,
    agree,
    error: errors.length ? quantile(errors, 0.5) : Infinity,
    front: (front + 1) / (errors.length + 2),
    ...upright(X, sizes, cams, trunk),
  };
}
/** The readings that may be right. An unclear light belongs to the LED that should be right there, if there is one. */
function believable(settled, view, k) {
  const read = new Map();
  for (const point of view.points) if (distance(settled, view, k, point) < 2 * FITS) read.set(point.id, point);
  for (const { u, v, ids } of view.maybe) {
    for (const id of ids) {
      if (!read.has(id) && distance(settled, view, k, { id, u, v }) < FITS) read.set(id, { id, u, v });
    }
  }
  return [...read.values()];
}
/** Of the readings that fit: how far each is off, how many are of LEDs on the phone's side of
 * the trunk, and from how many directions each LED was seen. */
function whatFits(settled, views, believed, [trunkX, trunkY]) {
  const { tree: { X }, cams } = settled;
  const directions = Array.from({ length: X.length / 3 }, () => []), errors = [];
  let front = 0;
  believed.forEach((points, k) => {
    const { C: place } = cams[k];
    for (const point of points) {
      const error = distance(settled, views[k], k, point);
      if (error > FITS) continue;
      errors.push(error);
      const led = X.subarray(3 * point.id, 3 * point.id + 3), known = directions[point.id];
      const way = unit(place.map((value, axis) => value - led[axis]));
      if (known.every(other => dot(way, other) < Math.cos(APART))) known.push(way);
      if ((led[0] - trunkX) * (place[0] - trunkX) + (led[1] - trunkY) * (place[1] - trunkY) > 0) front++;
    }
  });
  return { seen: directions.map(list => list.length), errors, front };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function unit(way) {
  const length = Math.hypot(...way);
  return way.map(value => value / length);
}
function meanOf(X, axis) {
  let total = 0;
  for (let i = axis; i < X.length; i += 3) total += X[i];
  return total / (X.length / 3);
}

/** The layout with the trunk in the middle, the lowest LED on the floor, and the side it was filmed from in front. */
function upright(X, sizes, cams, [trunkX, trunkY]) {
  let floor = Infinity;
  for (let i = 2; i < X.length; i += 3) floor = Math.min(floor, X[i]);
  const from = cams.map(({ C }) => Math.atan2(C[1] - trunkY, C[0] - trunkX));
  const turn = FRONT - Math.atan2(sum(from.map(Math.sin)), sum(from.map(Math.cos)));
  const cos = Math.cos(turn), sin = Math.sin(turn);
  let at = 0;
  const strings = sizes.map(count => ({ points: Array.from({ length: count }, () => {
    const x = X[at] - trunkX, y = X[at + 1] - trunkY, z = X[at + 2] - floor;
    at += 3;
    return [cos * x - sin * y, sin * x + cos * y, z].map(value => Number(value.toFixed(3)));
  }) }));
  // No side is more than half way round from the front.
  const sides = from.map(angle => FRONT + Math.atan2(Math.sin(angle + turn - FRONT), Math.cos(angle + turn - FRONT)));
  return { layout: { strings }, sides };
}
/** How many times the strings go round, on average; below 0 clockwise, seen from above. X: x, y, z of every LED. */
export function turnsOf(X, sizes) {
  const middleX = meanOf(X, 0), middleY = meanOf(X, 1);
  let angle = 0, first = 0;
  for (const count of sizes) {
    for (let led = first + 1; led < first + count; led++) {
      const here = 3 * led, before = here - 3;
      const [x0, y0, x1, y1] = [X[before] - middleX, X[before + 1] - middleY, X[here] - middleX, X[here + 1] - middleY];
      angle += Math.atan2(x0 * y1 - y0 * x1, x0 * x1 + y0 * y1);
    }
    first += count;
  }
  return angle / (2 * Math.PI) / sizes.length;
}
/** The start for the tree that looks the same from everywhere, but wound the other way: front and
 * back change places. */
function mirrored({ tree, cams, turns }) {
  return {
    points: tree.X.map((value, i) => (i % 3 === 0 ? -value : value)),
    wire: tree.wire,
    turns,
    cams: cams.map(({ C: [x, y, z], f }) => phone(Math.atan2(y, -x), [0, 0, z], Math.hypot(x, y), Math.exp(f))),
  };
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), outAt = args.indexOf('--out');
  const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
  const sizes = args.shift().split(',').map(Number), began = Date.now();
  const views = args.map(file => JSON.parse(fs.readFileSync(file, 'utf8')));
  const result = solve(views, { sizes, log: message => console.log(message) });
  if (result) {
    const seconds = ((Date.now() - began) / 1000).toFixed(1), unsure = result.other ? ', or its mirror image' : '';
    console.log(`${seconds} s, ${result.turns} turns ${wayRound(result.clockwise)}${unsure}`);
    if (out) fs.writeFileSync(out, JSON.stringify(result.layout));
  } else console.log('not enough to go by');
}
