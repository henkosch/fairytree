/* The first guess for the scan: a wire wound round a cone, as it must have
 * gone to be seen where the videos saw it.
 *
 * How high each LED is, and which end of the string is up, the videos tell
 * directly. How far round the tree it is does not show in one picture: an LED
 * in the middle may be in front or behind. But the wire goes round the same
 * way all along, and what is in front is seen more often than what is behind
 * the branches. So for a number of turns and a direction, the most likely way
 * round is found LED by LED, and the best numbers of turns are kept.
 */
import { phone } from './adjust.js';
import { TAU, clamp, mod } from '../web/effects/lib/math.js';

const TURNS = [2.5, 3.2, 4, 5, 6.2, 7.6, 9.4, 11.5, 14, 17, 21, 26];
const STATES = 72;                       // steps of 5 degrees round the tree
const PER_TURN = 12;                     // the way round is worked out for this many places a turn
export const quantile = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.round(q * (s.length - 1))]; };

/** How many lights a video must have read to say anything about the map: two rows
 * of four at least, for the two ends of the cone. Of a long string a few may all
 * be mistaken; a short one has no more to give. */
export const enough = leds => Math.min(12, Math.max(8, 0.4 * leds));

/** What every video says by itself: { side, height } of each LED it read. Side is
 * -1..1 across the cone at that height, height 0..1 from its lowest LED to its highest. */
function outline(view) {
  const vs = view.points.map(p => p.v), top = quantile(vs, 0.01), high = Math.max(1, quantile(vs, 0.99) - top);
  // The left and right edge at some heights, and a straight trunk and cone
  // through them. Every row has as many lights, so a short string has some too.
  const down = [...view.points].sort((a, b) => a.v - b.v), count = Math.min(5, Math.floor(down.length / 4));
  const rows = Array.from({ length: count }, (_, k) => {
    const row = down.slice(Math.floor(k * down.length / count), Math.floor((k + 1) * down.length / count)), us = row.map(p => p.u);
    const left = quantile(us, 0.05), right = quantile(us, 0.95);
    return { y: (quantile(row.map(p => p.v), 0.5) - top) / high, middle: (left + right) / 2, reach: (right - left) / 2, w: row.length };
  });
  const middle = line(rows.map(r => [r.y, r.middle, r.w])), reach = line(rows.map(r => [r.y, r.reach, r.w]));
  const width = y => Math.max(0.1 * reach(1), 1.05 * reach(y), 4);
  const at = new Map(view.points.map(p => {
    const y = (p.v - top) / high, inside = clamp(y, 0, 1);
    return [p.id, { side: (p.u - middle(inside)) / width(inside), height: 1 - y }];
  }));
  return { at, high, width: h => width(1 - h) / high };
}
/** The straight line through [x, y, weight]. */
function line(points) {
  let w = 0, x = 0, y = 0, xx = 0, xy = 0;
  for (const [a, b, c] of points) { w += c; x += c * a; y += c * b; xx += c * a * a; xy += c * a * b; }
  const d = w * xx - x * x, k = Math.abs(d) < 1e-9 ? 0 : (w * xy - x * y) / d;
  return a => (y - k * x) / w + k * a;
}

/** How high each LED of a string is, from readings [place on the string, height]: it only climbs, or only sinks. */
function climb(readings, count) {
  if (readings.length < 3) return null;
  const sorted = [...readings].sort((a, b) => a[0] - b[0]);
  // Alone, an LED may be misread or hang low in front: the middle of its neighbours counts.
  const calm = sorted.map(([i], k) => [i, quantile(sorted.slice(Math.max(0, k - 4), k + 5).map(r => r[1]), 0.5)]);
  const along = way => {
    const pools = [];
    for (const [i, h] of calm) {
      pools.push({ sum: way * h, n: 1, from: i, to: i });
      while (pools.length > 1 && pools.at(-2).sum / pools.at(-2).n > pools.at(-1).sum / pools.at(-1).n) {
        const b = pools.pop(), a = pools.pop();
        pools.push({ sum: a.sum + b.sum, n: a.n + b.n, from: a.from, to: b.to });
      }
    }
    const knots = pools.map(p => [(p.from + p.to) / 2, way * p.sum / p.n]);
    return { knots, off: calm.reduce((a, [i, h]) => a + (h - between(knots, i)) ** 2, 0) };
  };
  const up = along(1), down = along(-1), { knots } = up.off <= down.off ? up : down;
  // The readings make a stair; the wire climbs a little all the time.
  const stair = Array.from({ length: count }, (_, i) => clamp(between(knots, i), 0, 1)), wide = Math.ceil(count / 16);
  return stair.map((_, i) => { const near = stair.slice(Math.max(0, i - wide), i + wide + 1); return near.reduce((a, h) => a + h, 0) / near.length; });
}
function between(knots, x) {
  if (knots.length === 1) return knots[0][1];
  let k = 1;
  while (k < knots.length - 1 && knots[k][0] < x) k++;
  const [a, b] = [knots[k - 1], knots[k]], u = (x - a[0]) / (b[0] - a[0] || 1);
  return a[1] + (b[1] - a[1]) * u;
}

/**
 * Starting trees for the views, each with enough readings, the most likely first: [{ points, wire, cams, turns, clockwise, cost }].
 * hints: { turns, clockwise }, what the person knows about the tree.
 */
export function startingTrees(views, sizes, hints = {}) {
  const first = sizes.map((_, s) => sizes.slice(0, s).reduce((a, n) => a + n, 0)), total = sizes.reduce((a, n) => a + n, 0);
  const seen = views.map(outline);
  const order = views.map((_, k) => k).sort((a, b) => views[b].points.length - views[a].points.length);
  if (!order.length) return [];

  // Heights: every video has its own scale; one after another they are laid over the first.
  const heights = Array.from({ length: total }, () => []);
  let height = null;
  for (const k of order) {
    const pairs = height ? [...seen[k].at].map(([id, o]) => [o.height, height[id], 1]) : [];
    const lay = pairs.length > 10 ? line(pairs) : h => h;
    for (const [id, o] of seen[k].at) heights[id].push(lay(o.height));
    const climbs = sizes.map((count, s) => climb(Array.from({ length: count }, (_, i) => heights[first[s] + i].map(h => [i, h])).flat(), count));
    // A string nobody saw goes the way another one does.
    const usual = climbs.find(c => c) || [0, 1];
    height = sizes.flatMap((count, s) => climbs[s] || Array.from({ length: count }, (_, i) => usual[Math.round(i / Math.max(1, count - 1) * (usual.length - 1))]));
  }
  const radius = height.map(h => 0.85 * quantile(order.map(k => seen[k].width(h)), 0.5));

  const tries = [];
  for (const turns of hints.turns ? [0.85, 1, 1.15].map(f => f * hints.turns) : TURNS)
    for (const clockwise of [false, true]) tries.push({ turns, clockwise, ...wayRound(turns, clockwise ? -1 : 1) });
  tries.sort((a, b) => a.cost - b.cost);
  return tries.map(({ angle, side, ...rest }) => ({ ...rest, ...inSpacings(angle, side) }));

  /** The angle of every LED, and the side each video was taken from. */
  function wayRound(turns, way) {
    // Places along each string, equally far apart in angle; every LED belongs to the nearest.
    const strings = sizes.map((count, s) => {
      let sum = 0;
      const own = height.slice(first[s], first[s] + count), steps = own.map((_, i) => (sum += i ? 1 / (radius[first[s] + i] + 0.02) : 0));
      const share = Math.max(1, TAU * turns * (Math.max(...own) - Math.min(...own))), places = Math.max(2, Math.round(share / TAU * PER_TURN) + 1);
      return { count, expected: steps.map(d => d / (sum || 1) * share), places, pace: share / (places - 1) };
    });
    const sides = seen.map(() => null);
    sides[order[0]] = 0;
    let found = null;
    for (let round = 0; round < 4; round++) {
      found = strings.map((string, s) => track(string, first[s], sides, way));
      const angle = found.flatMap(f => f.angle);
      // Where each phone stood, given the way round.
      for (const k of order) if (round || k !== order[0]) {
        let best = Infinity;
        for (let state = 0; state < STATES; state++) {
          let cost = 0;
          for (const [id, o] of seen[k].at) cost += unlikely(o.side, angle[id] - state / STATES * TAU);
          if (cost < best) { best = cost; sides[k] = state / STATES * TAU; }
        }
      }
    }
    return { angle: found.flatMap(f => f.angle), side: sides, cost: found.reduce((a, f) => a + f.cost, 0) };
  }

  /** The likeliest angles along one string: the shortest path through places x directions. */
  function track({ count, expected, places, pace }, from, sides, way) {
    const costs = new Float64Array(places * STATES), nearest = expected.map(e => clamp(Math.round(e / pace), 0, places - 1));
    for (const k of order) {
      if (sides[k] === null) continue;
      for (let i = 0; i < count; i++) {
        const o = seen[k].at.get(from + i);
        if (!o) continue;
        const off = way * (expected[i] - nearest[i] * pace) - sides[k];
        for (let a = 0; a < STATES; a++) costs[nearest[i] * STATES + a] += unlikely(o.side, a / STATES * TAU + off);
      }
    }
    // From one place to the next about `pace` further, at least a little.
    const usual = pace / TAU * STATES, most = Math.ceil(2.6 * usual), back = new Int16Array(places * STATES);
    let now = costs.slice(0, STATES);
    for (let p = 1; p < places; p++) {
      const next = new Float64Array(STATES).fill(Infinity);
      for (let a = 0; a < STATES; a++) for (let d = 1; d <= most; d++) {
        const cost = now[mod(a - way * d, STATES)] + 4 * Math.log(d / usual) ** 2;
        if (cost < next[a]) { next[a] = cost; back[p * STATES + a] = d; }
      }
      for (let a = 0; a < STATES; a++) next[a] += costs[p * STATES + a];
      now = next;
    }
    let at = now.indexOf(Math.min(...now)), angle = at / STATES * TAU;
    const cost = now[at], angles = new Float64Array(places);
    for (let p = places - 1; p >= 0; p--) { angles[p] = angle; const d = way * back[p * STATES + at]; angle -= d / STATES * TAU; at = mod(at - d, STATES); }
    return { cost, angle: expected.map(e => { const p = clamp(Math.floor(e / pace), 0, places - 2); return angles[p] + (angles[p + 1] - angles[p]) * (e / pace - p); }) };
  }

  /** As a tree in LED spacings, with the phones around it. */
  function inSpacings(angle, side) {
    const flat = angle.map((a, id) => [radius[id] * Math.cos(a), radius[id] * Math.sin(a), height[id]]);
    const gaps = sizes.map((count, s) => flat.slice(first[s] + 1, first[s] + count).map((p, i) => Math.hypot(...p.map((v, c) => v - flat[first[s] + i][c]))));
    // Strings may have their LEDs farther apart or closer: the wire between two is told for each.
    const usual = quantile(gaps.flat(), 0.5) || 1, scale = 0.95 / usual;
    const cams = views.map((view, k) => {
      const focal = 0.8 * Math.max(view.width, view.height);
      return phone(side[k] + Math.PI, [0, 0, scale / 2], focal * scale / seen[k].high, focal);
    });
    return { points: Float64Array.from(flat.flatMap(p => p.map(v => v * scale))), wire: gaps.map(g => (g.length ? quantile(g, 0.5) / usual : 1)), cams };
  }
}
/** How unlikely it is to see an LED at this side (-1..1) if it is this far round from the phone. */
function unlikely(side, angle) {
  const off = side - Math.sin(angle), front = Math.cos(angle);
  return Math.min(2.5, off * off / 0.12) + (front < 0 ? 1.1 : 0.27 * (1 - front));
}
