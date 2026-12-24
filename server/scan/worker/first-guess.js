/* The first guess for the scan: a wire wound round a cone, as it must have
 * gone to be seen where the videos saw it.
 *
 * How high each LED is, and which end of the string is up, the videos tell
 * directly. How far round the tree it is does not show in one picture: an LED
 * in the middle may be in front or behind. But the wire goes round the same
 * way all along, and what is in front is seen more often than what is behind
 * the branches. So for a number of turns and a direction, the most likely way
 * round is found LED by LED, and the best numbers of turns are kept.
 *
 * Two well-known methods do the work: isotonic regression for the heights
 * (climb), and the Viterbi algorithm for the way round (likeliestWay).
 */
import { phone } from './camera.js';
import { TAU, clamp, mod } from '../../../shared/math/math.js';

/** Numbers of turns to try, if nobody said it. If somebody did, it may be a little wrong. */
const TURNS = [2.5, 3.2, 4, 5, 6.2, 7.6, 9.4, 11.5, 14, 17, 21, 26];
const ABOUT = [0.85, 1, 1.15];
const DIRECTIONS = 72;                   // steps of 5 degrees round the tree
const PLACES_PER_TURN = 12;              // the way round is worked out for this many places a turn
const ROUNDS = 4;                        // of finding the way round, then the phones, then the way round again
const LENS = 0.8;                        // the usual focal length of a phone, by the long side of the picture
const SPACING = 0.95;                    // how far apart two LEDs are, in lengths of the wire between them

const sum = list => list.reduce((total, value) => total + value, 0);
export const quantile = (list, q) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.round(q * (sorted.length - 1))];
};

/** How many lights a video must have read to say anything about the map: two rows
 * of four at least, for the two ends of the cone. Of a long string a few may all
 * be mistaken; a short one has no more to give. */
export const enough = leds => Math.min(12, Math.max(8, 0.4 * leds));

// ------------------------------------------------------ what one video says
/** What a video says by itself:
 *   lights   Map of LED -> { side, height }: side is -1..1 across the cone at that
 *            height, height 0..1 from the lowest LED to the highest
 *   high     the height of the tree in the picture, in pixels
 *   width(h) half the width of the cone at a height, in tree heights */
function outline(view) {
  const vs = view.points.map(p => p.v), top = quantile(vs, 0.01), high = Math.max(1, quantile(vs, 0.99) - top);
  const down = v => (v - top) / high;
  const rows = edges(view.points).map(row => ({ ...row, y: down(row.v) }));
  // A straight trunk and a straight cone through the edges.
  const middle = lineThrough(rows.map(row => ({ x: row.y, y: (row.left + row.right) / 2, weight: row.count })));
  const reach = lineThrough(rows.map(row => ({ x: row.y, y: (row.right - row.left) / 2, weight: row.count })));
  const width = y => Math.max(0.1 * reach(1), 1.05 * reach(y), 4);
  const lights = new Map(view.points.map(point => {
    const y = down(point.v), inside = clamp(y, 0, 1);
    return [point.id, { side: (point.u - middle(inside)) / width(inside), height: 1 - y }];
  }));
  return { lights, high, width: height => width(1 - height) / high };
}
/** The left and the right edge of the tree at up to five heights. Every row has as many
 * lights, so a short string has some too. */
function edges(points) {
  const down = [...points].sort((a, b) => a.v - b.v), count = Math.min(5, Math.floor(down.length / 4));
  return Array.from({ length: count }, (_, k) => {
    const row = down.slice(Math.floor(k * down.length / count), Math.floor((k + 1) * down.length / count));
    const us = row.map(p => p.u), v = quantile(row.map(p => p.v), 0.5);
    return { v, left: quantile(us, 0.05), right: quantile(us, 0.95), count: row.length };
  });
}
/** The straight line that fits { x, y, weight } best, as a function of x. */
function lineThrough(points) {
  const total = of => sum(points.map(of));
  const w = total(p => p.weight), x = total(p => p.weight * p.x), y = total(p => p.weight * p.y);
  const xx = total(p => p.weight * p.x * p.x), xy = total(p => p.weight * p.x * p.y);
  const spread = w * xx - x * x, slope = Math.abs(spread) < 1e-9 ? 0 : (w * xy - x * y) / spread;
  return at => (y - slope * x) / w + slope * at;
}

// ------------------------------------------------------------- the heights
/** How high each LED of a string is, from readings { led, height }: the wire only
 * climbs, or only sinks. Null if there are too few. */
function climb(readings, count) {
  if (readings.length < 3) return null;
  const sorted = [...readings].sort((a, b) => a.led - b.led);
  // Alone, an LED may be misread or hang low in front: the middle of its neighbours counts.
  const calm = sorted.map(({ led }, k) => {
    const near = sorted.slice(Math.max(0, k - 4), k + 5);
    return { led, height: quantile(near.map(r => r.height), 0.5) };
  });
  const up = onlyUp(calm), upsideDown = onlyUp(calm.map(r => ({ ...r, height: -r.height })));
  const down = upsideDown.map(([led, height]) => [led, -height]);
  const off = steps => sum(calm.map(r => (r.height - between(steps, r.led)) ** 2));
  const steps = off(up) <= off(down) ? up : down;
  // The steps make a stair; the wire climbs a little all the time.
  const stair = Array.from({ length: count }, (_, led) => clamp(between(steps, led), 0, 1));
  const wide = Math.ceil(count / 16);
  return stair.map((_, led) => {
    const near = stair.slice(Math.max(0, led - wide), led + wide + 1);
    return sum(near) / near.length;
  });
}
/** Isotonic regression by pooling: the nearest heights that never sink, as [middle of the
 * pool, height]. Wherever a pool is lower than the one before, the two become one. */
function onlyUp(readings) {
  const pools = [], heightOf = pool => pool.sum / pool.count;
  for (const { led, height } of readings) {
    let pool = { sum: height, count: 1, from: led, to: led };
    while (pools.length && heightOf(pools.at(-1)) > heightOf(pool)) {
      const before = pools.pop();
      pool = { sum: before.sum + pool.sum, count: before.count + pool.count, from: before.from, to: pool.to };
    }
    pools.push(pool);
  }
  return pools.map(pool => [(pool.from + pool.to) / 2, heightOf(pool)]);
}
/** The height at x on straight lines through the points, and beyond them. */
function between(points, x) {
  if (points.length === 1) return points[0][1];
  let k = 1;
  while (k < points.length - 1 && points[k][0] < x) k++;
  const [x0, y0] = points[k - 1], [x1, y1] = points[k];
  return y0 + (y1 - y0) * ((x - x0) / (x1 - x0 || 1));
}
/** The height of every LED, from all videos. Each has a scale of its own: one after
 * another they are laid over what the ones before said. */
function heightsOf(outlines, strings) {
  const total = sum(strings.map(string => string.count)), said = Array.from({ length: total }, () => []);
  let heights = null;
  for (const { lights } of outlines) {
    const both = heights ? [...lights].map(([id, light]) => ({ x: light.height, y: heights[id], weight: 1 })) : [];
    const lay = both.length > 10 ? lineThrough(both) : height => height;
    for (const [id, light] of lights) said[id].push(lay(light.height));
    const climbs = strings.map(({ first, count }) => {
      const readings = said.slice(first, first + count).flatMap((list, led) => list.map(height => ({ led, height })));
      return climb(readings, count);
    });
    // A string nobody saw goes the way another one does.
    const usual = climbs.find(Boolean) ?? [0, 1];
    heights = strings.flatMap(({ count }, s) => climbs[s] ?? stretched(usual, count));
  }
  return heights;
}

/** A list made longer or shorter: so many of its values, from the first to the last. */
function stretched(list, count) {
  const step = i => Math.round(i / Math.max(1, count - 1) * (list.length - 1));
  return Array.from({ length: count }, (_, i) => list[step(i)]);
}

// ----------------------------------------------------------- the way round
/** How unlikely it is to see an LED at this side (-1..1) if it is this far round from the phone. */
function unlikely(side, angle) {
  const off = side - Math.sin(angle), front = Math.cos(angle);
  return Math.min(2.5, off * off / 0.12) + (front < 0 ? 1.1 : 0.27 * (1 - front));
}
const angleOf = direction => direction / DIRECTIONS * TAU;

/** Cuts the way of a string round the tree into places equally far apart in angle; every LED
 * belongs to the nearest. Where the tree is thin, the same wire goes farther round. */
function placesAlong(string, heights, radius, turns) {
  const own = heights.slice(string.first, string.first + string.count);
  const range = Math.max(...own) - Math.min(...own), whole = Math.max(1, TAU * turns * range);
  let way = 0;
  const steps = own.map((_, i) => {
    if (i > 0) way += 1 / (radius[string.first + i] + 0.02);
    return way;
  });
  const count = Math.max(2, Math.round(whole / TAU * PLACES_PER_TURN) + 1), pace = whole / (count - 1);
  const expected = steps.map(step => step / (way || 1) * whole);
  const nearest = expected.map(angle => clamp(Math.round(angle / pace), 0, count - 1));
  return { first: string.first, count, pace, expected, nearest };
}

/** The way round for a number of turns: { angles: of every LED, sides: where each video was taken
 * from, cost }. The angles tell where the phones stood, and those tell the angles better. */
function wayRound(turns, clockwise, { outlines, strings, heights, radius }) {
  const way = clockwise ? -1 : 1;
  const wires = strings.map(string => placesAlong(string, heights, radius, turns));
  const sides = outlines.map(() => null);
  sides[0] = 0;
  let found = null, angles = null;
  for (let round = 0; round < ROUNDS; round++) {
    found = wires.map(wire => likeliestWay(wire, outlines, sides, way));
    angles = found.flatMap(one => one.angles);
    // The first phone is where the counting starts, until all the others have a place.
    for (let k = round > 0 ? 0 : 1; k < outlines.length; k++) sides[k] = sideOf(outlines[k].lights, angles);
  }
  return { turns, clockwise, angles, sides, cost: sum(found.map(one => one.cost)) };
}
/** Where a phone stood, given the angle of every LED. */
function sideOf(lights, angles) {
  let best = null, least = Infinity;
  for (let direction = 0; direction < DIRECTIONS; direction++) {
    let cost = 0;
    for (const [id, light] of lights) cost += unlikely(light.side, angles[id] - angleOf(direction));
    if (cost < least) {
      least = cost;
      best = angleOf(direction);
    }
  }
  return best;
}
/** The likeliest angles along one string: the cheapest path through places and
 * directions, found place by place (Viterbi algorithm). */
function likeliestWay(wire, outlines, sides, way) {
  const costs = costsOf(wire, outlines, sides, way);
  // From one place to the next it is about `pace` further, at least a little.
  const usual = wire.pace / TAU * DIRECTIONS, most = Math.ceil(2.6 * usual);
  const cameBy = new Int16Array(wire.count * DIRECTIONS);              // the best step to each place and direction
  let total = costs.slice(0, DIRECTIONS);
  for (let place = 1; place < wire.count; place++) {
    const next = new Float64Array(DIRECTIONS).fill(Infinity), at = place * DIRECTIONS;
    for (let direction = 0; direction < DIRECTIONS; direction++) {
      for (let step = 1; step <= most; step++) {
        const cost = total[mod(direction - way * step, DIRECTIONS)] + 4 * Math.log(step / usual) ** 2;
        if (cost < next[direction]) {
          next[direction] = cost;
          cameBy[at + direction] = step;
        }
      }
    }
    for (let direction = 0; direction < DIRECTIONS; direction++) next[direction] += costs[at + direction];
    total = next;
  }
  // Back from the cheapest end.
  const cost = Math.min(...total), angleAt = new Float64Array(wire.count);
  let direction = total.indexOf(cost), angle = angleOf(direction);
  for (let place = wire.count - 1; place >= 0; place--) {
    angleAt[place] = angle;
    const step = way * cameBy[place * DIRECTIONS + direction];
    angle -= angleOf(step);
    direction = mod(direction - step, DIRECTIONS);
  }
  const angles = wire.expected.map(expected => {
    const along = expected / wire.pace, place = clamp(Math.floor(along), 0, wire.count - 2);
    return angleAt[place] + (angleAt[place + 1] - angleAt[place]) * (along - place);
  });
  return { cost, angles };
}
/** What it costs to be in each direction at each place, by the videos whose side is known. */
function costsOf(wire, outlines, sides, way) {
  const costs = new Float64Array(wire.count * DIRECTIONS);
  outlines.forEach(({ lights }, k) => {
    if (sides[k] === null) return;
    wire.nearest.forEach((place, led) => {
      const light = lights.get(wire.first + led);
      if (!light) return;
      const off = way * (wire.expected[led] - place * wire.pace) - sides[k];
      for (let direction = 0; direction < DIRECTIONS; direction++) {
        costs[place * DIRECTIONS + direction] += unlikely(light.side, angleOf(direction) + off);
      }
    });
  });
  return costs;
}

/** A tree in LED spacings, with the phones around it. `views` and `outlines` are in the same order. */
function inSpacings({ angles, sides }, { views, outlines, strings, heights, radius }) {
  const points = angles.map((angle, id) => [radius[id] * Math.cos(angle), radius[id] * Math.sin(angle), heights[id]]);
  const gaps = strings.map(({ first, count }) => {
    const own = points.slice(first, first + count);
    return own.slice(1).map((point, i) => Math.hypot(...point.map((value, axis) => value - own[i][axis])));
  });
  // Strings may have their LEDs farther apart or closer: the wire between two is told for each.
  const usual = quantile(gaps.flat(), 0.5) || 1, scale = SPACING / usual;
  const cams = views.map((view, k) => {
    const focal = LENS * Math.max(view.width, view.height);
    return phone(sides[k] + Math.PI, [0, 0, scale / 2], focal * scale / outlines[k].high, focal);
  });
  return {
    points: Float64Array.from(points.flat().map(value => value * scale)),
    wire: gaps.map(list => (list.length ? quantile(list, 0.5) / usual : 1)),
    cams,
  };
}

/**
 * Starting trees for the views, each with enough readings, the most likely first:
 * [{ points, wire, cams, turns, clockwise, cost }], see bundle-adjustment.js for the first three.
 * hints: { turns, clockwise }, what the person knows about the tree.
 */
export function startingTrees(views, sizes, hints = {}) {
  if (!views.length) return [];
  // The video that read most comes first, for the others are laid over it.
  const order = views.map((_, k) => k).sort((a, b) => views[b].points.length - views[a].points.length);
  const ordered = order.map(k => views[k]), outlines = ordered.map(outline);
  const strings = sizes.map((count, s) => ({ first: sum(sizes.slice(0, s)), count }));
  const heights = heightsOf(outlines, strings);
  const radius = heights.map(height => 0.85 * quantile(outlines.map(one => one.width(height)), 0.5));
  const seen = { views: ordered, outlines, strings, heights, radius };

  const wanted = hints.turns ? ABOUT.map(factor => factor * hints.turns) : TURNS;
  const tries = wanted.flatMap(turns => [false, true].map(clockwise => wayRound(turns, clockwise, seen)));
  tries.sort((a, b) => a.cost - b.cost);
  return tries.map(one => {
    const { turns, clockwise, cost } = one, { points, wire, cams } = inSpacings(one, seen);
    // The phones in the order of the views again.
    return { points, wire, cams: views.map((_, k) => cams[order.indexOf(k)]), turns, clockwise, cost };
  });
}
