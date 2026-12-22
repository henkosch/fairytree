/* Where each LED sits on the tree. Any layout is moved onto the trunk and
 * scaled to the standard tree, so an effect always works on a tree of the same
 * height, whatever the number of strings and LEDs.
 */
import livingRoom from '../../trees/living_room.js';
import { TAU, mod, clamp, dist3 } from './math.js';

/** The standard tree's height. The living-room tree, measured in LED spacings
 * along its wire; all sizes in the effects are in the same unit. */
export const ZTOP = 27.071;
/** LEDs in a standard string: what patterns along the wire are made for. */
const STANDARD_LEDS = 200;
/** How far a place on the standard tree is from the nearest LED, on average. */
const STANDARD_GAP = 1.06;

/**
 * A place in the room. The trunk is at x = 0 and y = 0, z goes up from 0 at the
 * lowest LED to ZTOP, and the unit is about the distance of two neighbours on the wire.
 * @typedef {{ x: number, y: number, z: number }} Point
 */
/**
 * An LED: a point that also knows its height as a share of the tree (0..1)
 * and its angle round the trunk (0..TAU).
 * @typedef {{ height: number, angle: number, x: number, y: number, z: number }} Led
 */

/** For each string its LEDs. @type {Led[][]} */
export let strings = [];
/** The LEDs of all strings in one row; bulbId() is the place in it. */
export let allLeds = [];
/** LEDs all over the tree, whichever string is being drawn: the first string
 * if it climbs all the way, else all of them. */
export let landmarks = [];
/** How far the farthest LED is from the trunk. */
export let REACH = 0;
/** On a sparse tree a small light would vanish between the LEDs, so there it
 * grows: this is added to the square of its size. 0 on the standard tree. */
export let WIDENING = 0;

/** More LEDs than anybody hangs on a tree; a file with more is a mistake or a trap. */
const MOST_LEDS = 10000;

let first = [];        // the number of each string's first LED
let spacing = [];      // the average distance between neighbours on each string
let radii = [];        // the tree's radius at 101 heights
let parallel = [];     // for each string: does it go up the tree together with the first?
const followers = [];

/** A layout moved onto the trunk (`trunk: [x, y]` if it says where that is, else the middle of its LEDs) and scaled to the standard height: for each string its LEDs. */
export function standard(layout) {
  refuseBad(layout);
  // Each place counts once: LEDs that could not be found are often written down where another one is.
  const points = [...new Map(layout.strings.flatMap(s => s.points).map(p => [p.join(), p])).values()];
  const middle = c => points.reduce((a, p) => a + p[c], 0) / points.length, { trunk } = layout;
  const [cx, cy] = Array.isArray(trunk) && trunk.length === 2 && trunk.every(Number.isFinite) ? trunk : [middle(0), middle(1)];
  const z0 = Math.min(...points.map(p => p[2])), scale = ZTOP / ((Math.max(...points.map(p => p[2])) - z0) || 1);
  if (!Number.isFinite(scale)) throw new Error('this layout is too small to be a tree');
  return layout.strings.map(s => s.points.map(p => {
    const x = (p[0] - cx) * scale, y = (p[1] - cy) * scale, z = (p[2] - z0) * scale;
    return { height: z / ZTOP, angle: mod(Math.atan2(y, x), TAU), x, y, z };
  }));
}

/** Puts a layout into use. A bad one is refused, and the tree stays as it was. */
export function useTree(layout) {
  strings = standard(layout);
  allLeds = strings.flat();
  first = strings.map((_, k) => strings.slice(0, k).reduce((a, s) => a + s.length, 0));
  spacing = strings.map(s => s.slice(1).reduce((sum, L, i) => sum + dist3(L, s[i]), 0) / Math.max(1, s.length - 1) || 1);
  parallel = strings.map(s => s.length === strings[0].length && s.reduce((sum, L, i) => sum + Math.abs(L.z - strings[0][i].z), 0) / s.length < 0.2 * ZTOP);
  const heights = strings[0].map(L => L.z);
  landmarks = Math.max(...heights) - Math.min(...heights) > 0.75 * ZTOP ? strings[0] : allLeds;
  REACH = Math.max(...allLeds.map(L => Math.hypot(L.x, L.y)));
  radii = Array.from({ length: 101 }, (_, k) => {
    let sum = 0, weight = 0;
    for (const L of allLeds) {
      const w = Math.exp(-0.5 * ((L.z - k / 100 * ZTOP) / (0.07 * ZTOP)) ** 2);
      sum += w * Math.hypot(L.x, L.y); weight += w;
    }
    return sum / weight;
  });
  WIDENING = 0.4 * Math.max(0, averageGap() ** 2 - (1.15 * STANDARD_GAP) ** 2);
  spirals.clear();
  followers.forEach(follow => follow());
}

function refuseBad(layout) {
  if (!Array.isArray(layout?.strings) || !layout.strings.length) throw new Error('a layout needs at least one string');
  layout.strings.forEach((s, k) => {
    if (!Array.isArray(s?.points)) throw new Error(`string ${k + 1} of the layout has no points`);
  });
  const leds = layout.strings.reduce((sum, s) => sum + s.points.length, 0);
  if (leds > MOST_LEDS) throw new Error(`this layout has ${leds} LEDs; ${MOST_LEDS} is the most`);
  layout.strings.forEach((s, k) => {
    s.points.forEach((P, i) => {
      if (!Array.isArray(P) || P.length < 3 || !P.slice(0, 3).every(Number.isFinite)) throw new Error(`LED ${i + 1} of string ${k + 1} has no proper place: three numbers are needed`);
    });
  });
  if (!layout.strings.some(s => s.points.length)) throw new Error('a layout needs at least one LED');
}

/** Runs when another tree comes into use: to forget what was worked out from the old one. */
export const onNewTree = follow => { followers.push(follow); };

/** How far places all over the surface are from the nearest LED, on average. */
function averageGap() {
  const PLACES = 200;
  let sum = 0;
  for (let k = 0; k < PLACES; k++) {
    const P = onSurface(2.39996 * k, (k + 0.5) / PLACES * ZTOP);
    sum += Math.min(...allLeds.map(L => dist3(L, P)));
  }
  return sum / PLACES;
}
/** The size to paint a light with: small ones grow most, large ones hardly. */
export const wide = size => (WIDENING ? Math.sqrt(size * size + WIDENING) : size);

/** The LEDs of the string being drawn. */
export const geo = p => strings[(p.string || 1) - 1];
/** An LED's number over all strings, from 0. */
export const bulbId = (p, i) => first[(p.string || 1) - 1] + i;
/** An LED's height, 0..1. */
export const heightOf = L => clamp(L.z / ZTOP, 0, 1);

/** For effects that take every string for a copy of the first, wound beside
 * it: the first string's LEDs if that is so, else the string's own. */
export const likeFirst = p => (parallel[(p.string || 1) - 1] ? strings[0] : geo(p));

/** The wire, for effects that run along it. LEDs count as one `step` of wire
 * each, less where they are packed closer than on the standard tree. Patterns
 * are painted on a stretch of `size` LEDs, `length` steps of wire: 200 or some
 * more. repeat() puts it on the string, over and over on a long one; a short
 * one shows its beginning. */
export function wire(p) {
  const k = (p.string || 1) - 1, n = strings[k].length, step = Math.min(1, spacing[k]);
  const laps = Math.max(1, Math.round(n * step / STANDARD_LEDS)), size = Math.ceil(Math.max(n / laps, STANDARD_LEDS / step));
  return { step, size, length: size * step };
}
export const repeat = (p, stretch) => geo(p).map((_, i) => stretch[i % stretch.length]);

/** The tree's radius at a height: a smooth average of the LEDs around that
 * height, on all strings. Neighbouring LEDs sit now outside, now deep between
 * the branches, so following single LEDs would throw everything that moves
 * along the surface in and out from frame to frame. */
export function radiusAt(z) {
  const k = clamp(z / ZTOP * 100, 0, 100), i = Math.min(99, Math.floor(k));
  return radii[i] + (radii[i + 1] - radii[i]) * (k - i);
}
/** A point on the surface of the tree, `out` spacings outside it. @returns {Point} */
export const onSurface = (angle, z, out = 0) => pointAt(angle, radiusAt(z) + out, z);
/** A point at a distance from the trunk, inside the tree or outside. @returns {Point} */
export const pointAt = (angle, radius, z) => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), z });
/** A point in the middle of the tree: onTrunk(ZTOP) is its tip. @returns {Point} */
export const onTrunk = z => ({ x: 0, y: 0, z });

const spirals = new Map(), STEPS = 240;
/** A track winding round the tree from the foot to the tip, so many times. On a
 * cone an even angle is not an even pace: here `at(distance)` is the point after
 * so many LED spacings of track, `length` the whole way. `out` and `above` put
 * something beside the track. Before the start it goes on below the tree. */
export function spiral(turns) {
  if (spirals.has(turns)) return spirals.get(turns);
  const far = [0];                       // how far along the track each step is
  for (let k = 1; k <= STEPS; k++) far.push(far[k - 1] + Math.hypot(ZTOP / STEPS, TAU * turns / STEPS * radiusAt((k - 0.5) / STEPS * ZTOP)));
  const length = far[STEPS];
  function share(distance) {
    if (distance <= 0) return distance / length;
    if (distance >= length) return 1;
    let low = 0, high = STEPS;
    while (high - low > 1) { const half = (low + high) >> 1; if (far[half] <= distance) low = half; else high = half; }
    return (low + (distance - far[low]) / (far[high] - far[low])) / STEPS;
  }
  const track = { length, at(distance, out = 0, above = 0) { const u = share(distance); return onSurface(TAU * turns * u, ZTOP * u + above, out); } };
  spirals.set(turns, track);
  return track;
}

useTree(livingRoom);
