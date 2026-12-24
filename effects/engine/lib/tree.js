/* Where each LED sits on the tree. Any layout is moved onto the trunk and
 * scaled to the standard tree, so an effect always works on a tree of the same
 * height, whatever the number of strings and LEDs.
 */
import livingRoom from '../../../shared/trees/living_room.js';
import { keep } from './keep.js';
import { TAU, clamp, distance, mod } from '../../../shared/math/math.js';
import { seedOf } from '../../../shared/math/random.js';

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

/** The standard tree's height. The living-room tree, measured in LED spacings
 * along its wire; all sizes in the effects are in the same unit. */
export const ZTOP = 27.071;
/** How far a place on the standard tree is from the nearest LED, on average. */
const STANDARD_GAP = 1.06;
/** More LEDs than anybody hangs on a tree; a file with more is a mistake or a trap. */
const MOST_LEDS = 10000;

// The tree in use. Whoever imports one of these always sees that of now.
/** For each string its LEDs. @type {Led[][]} */
export let strings;
/** The LEDs of all strings in one row; bulbId() is the place in it. @type {Led[]} */
export let allLeds;
/** LEDs all over the tree, whichever string is being drawn: the first string
 * if it climbs all the way, else all of them. @type {Led[]} */
export let landmarks;
/** How far the farthest LED is from the trunk. */
export let REACH;
let layoutInUse, widening, firstNumbers, radii;              // see treeOf
const followers = [];       // whoever wants to know about another tree

// ------------------------------------------------------------------ putting a tree up
/** A layout moved onto the trunk (`trunk: [x, y]` if it says where that is, else the middle
 * of its LEDs) and scaled to the standard height: for each string its LEDs. @returns {Led[][]} */
export function standard(layout) {
  refuseBad(layout);
  // Each place counts once: LEDs that could not be found are often written down where another one is.
  const points = [...new Map(layout.strings.flatMap(s => s.points).map(p => [p.join(), p])).values()];
  const [trunkX, trunkY] = trunkOf(layout, points);
  const heights = points.map(([, , z]) => z), foot = Math.min(...heights);
  const scale = ZTOP / ((Math.max(...heights) - foot) || 1);
  if (!Number.isFinite(scale)) throw new Error('this layout is too small to be a tree');
  return layout.strings.map(s => s.points.map(([px, py, pz]) => {
    const x = (px - trunkX) * scale, y = (py - trunkY) * scale, z = (pz - foot) * scale;
    return { height: clamp(z / ZTOP, 0, 1), angle: mod(Math.atan2(y, x), TAU), x, y, z };
  }));
}
function trunkOf({ trunk }, points) {
  const isGiven = Array.isArray(trunk) && trunk.length === 2 && trunk.every(Number.isFinite);
  const middle = axis => points.reduce((sum, p) => sum + p[axis], 0) / points.length;
  return isGiven ? trunk : [middle(0), middle(1)];
}
function refuseBad(layout) {
  if (!Array.isArray(layout?.strings) || !layout.strings.length) throw new Error('a layout needs at least one string');
  layout.strings.forEach((s, k) => {
    if (!Array.isArray(s?.points)) throw new Error(`string ${k + 1} of the layout has no points`);
  });
  const leds = layout.strings.reduce((sum, s) => sum + s.points.length, 0);
  if (leds > MOST_LEDS) throw new Error(`this layout has ${leds} LEDs; ${MOST_LEDS} is the most`);
  layout.strings.forEach((s, k) => {
    const bad = s.points.findIndex(p => !Array.isArray(p) || p.length < 3 || !p.slice(0, 3).every(Number.isFinite));
    if (bad >= 0) throw new Error(`LED ${bad + 1} of string ${k + 1} has no proper place: three numbers are needed`);
  });
  if (!leds) throw new Error('a layout needs at least one LED');
}

const trees = new WeakMap();
/** All that is known about the tree of a layout. It is worked out once, as long as somebody has the layout. */
function treeOf(layout) {
  if (!trees.has(layout)) trees.set(layout, measured(standard(layout)));
  return trees.get(layout);
}
function measured(leds) {
  const all = leds.flat(), heights = leds[0].map(led => led.z), climbs = Math.max(...heights) - Math.min(...heights);
  const around = Array.from({ length: 101 }, (_, percent) => averageRadius(all, percent / 100 * ZTOP));
  return {
    strings: leds,
    allLeds: all,
    landmarks: climbs > 0.75 * ZTOP ? leds[0] : all,
    reach: Math.max(...all.map(fromTrunk)),
    /** The number of each string's first LED. */
    firstNumbers: leds.map((_, k) => leds.slice(0, k).reduce((sum, s) => sum + s.length, 0)),
    /** The tree's radius at 101 heights. */
    radii: around,
    /** On a sparse tree a small light would vanish between the LEDs, so there it
     * grows: this is added to the square of its size. 0 on the standard tree. */
    widening: 0.4 * Math.max(0, averageGap(all, around) ** 2 - (1.15 * STANDARD_GAP) ** 2),
  };
}
/** Puts a layout into use. A bad one is refused, and the tree stays as it was. For one that was in use
 * before this is quick, so several trees can be drawn in turn. */
export function useTree(layout) {
  const tree = treeOf(layout);
  if (layout === layoutInUse) return;
  layoutInUse = layout;
  ({ strings, allLeds, landmarks, reach: REACH, firstNumbers, radii, widening } = tree);
  followers.forEach(follow => follow());
}
/** What `work` returns, done while the tree of another layout is in use. It may not wait for anything:
 * afterwards the tree from before is back. */
export function onTree(layout, work) {
  const before = layoutInUse;
  useTree(layout);
  try {
    return work();
  } finally {
    useTree(before);
  }
}
/** Runs when another tree comes into use: to forget what was worked out from the old one. */
export function onNewTree(forget) {
  followers.push(forget);
}

const fromTrunk = ({ x, y }) => Math.hypot(x, y);
/** How far the LEDs around a height are from the trunk: the nearer in height, the more they count. */
function averageRadius(leds, z) {
  let sum = 0, weight = 0;
  for (const led of leds) {
    const counts = Math.exp(-0.5 * ((led.z - z) / (0.07 * ZTOP)) ** 2);
    sum += counts * fromTrunk(led);
    weight += counts;
  }
  return sum / weight;
}
/** How far places all over the surface are from the nearest LED, on average. */
function averageGap(leds, around) {
  const PLACES = 200, GOLDEN_ANGLE = 2.39996;      // turned by this each time, they lie evenly
  let sum = 0;
  for (let k = 0; k < PLACES; k++) {
    const z = (k + 0.5) / PLACES * ZTOP, point = pointAt(GOLDEN_ANGLE * k, radiusIn(around, z), z);
    sum += Math.min(...leds.map(led => distance(led, point)));
  }
  return sum / PLACES;
}

// ------------------------------------------------------------- the string being drawn
const stringOf = settings => (settings.string || 1) - 1;
/** The LEDs of the string being drawn. @returns {Led[]} */
export const placesOf = settings => strings[stringOf(settings)];
/** An LED's number over all strings, from 0. */
export const bulbId = (settings, index) => firstNumbers[stringOf(settings)] + index;
/** The seed for whatever the i-th LED of the string does by itself. It has this one and the four after it to
 * itself, own to own + 4: one for its pace, one for its colour ... A single one for everything would tie
 * them together, and the slow bulbs would all be red. */
export const ownSeed = (settings, index) => seedOf(settings) * 1000 + bulbId(settings, index) * 5;

// -------------------------------------------------------------------- points in the tree
/** The size to paint a light with: small ones grow most, large ones hardly. */
export const wide = size => (widening ? Math.sqrt(size * size + widening) : size);
/** The tree's radius at a height: a smooth average of the LEDs around that
 * height, on all strings. Neighbouring LEDs sit now outside, now deep between
 * the branches, so following single LEDs would throw everything that moves
 * along the surface in and out from frame to frame. */
export const radiusAt = z => radiusIn(radii, z);
function radiusIn(around, z) {
  const percent = clamp(z / ZTOP * 100, 0, 100), below = Math.min(99, Math.floor(percent));
  return around[below] + (around[below + 1] - around[below]) * (percent - below);
}
/** A point at a distance from the trunk, inside the tree or outside. @returns {Point} */
export const pointAt = (angle, radius, z) => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), z });
/** A point on the surface of the tree, `out` spacings outside it. @returns {Point} */
export const onSurface = (angle, z, out = 0) => pointAt(angle, radiusAt(z) + out, z);
/** A point in the middle of the tree: onTrunk(ZTOP) is its tip. @returns {Point} */
export const onTrunk = z => ({ x: 0, y: 0, z });
/** How far a place is from the middle of the tree in a direction { x, y, z } of length 1; below 0 it is on the other
 * side. bell(fromMiddle(place, axis), 1.5) is a disk of light through the whole tree, lying across the axis. */
export const fromMiddle = (place, direction) =>
  place.x * direction.x + place.y * direction.y + (place.z - ZTOP / 2) * direction.z;
/** A place on the surface by chance, { angle, z, point }: as likely here as there, so more often low
 * down, where the tree is wide. It is between the heights `lowest` and `highest`, from 0 to ZTOP like every z. */
export function somewhere(chance, lowest = 1.4, highest = 21) {
  // On a cone the surface above a height grows with the square of the way to the tip.
  const above = z => (ZTOP - clamp(z, 0, ZTOP)) ** 2;
  const angle = chance.uniform(0, TAU), z = ZTOP - Math.sqrt(chance.uniform(above(highest), above(lowest)));
  return { angle, z, point: onSurface(angle, z) };
}

const SPIRAL_STEPS = 240;
/** A track winding round the tree from the foot to the tip, so many times. On a
 * cone an even angle is not an even pace: here `at(distance)` is the point after
 * so many LED spacings of track, `length` the whole way. `out` and `above` put
 * something beside the track. Before the start it goes on below the tree. */
export const spiral = turns => keep(allLeds, `the helper spiral ${turns}`, () => track(turns));
function track(turns) {
  const rise = ZTOP / SPIRAL_STEPS, turn = TAU * turns / SPIRAL_STEPS;
  const walked = [0];                                 // how far along the track each step is
  for (let k = 1; k <= SPIRAL_STEPS; k++) {
    const radius = radiusAt((k - 0.5) / SPIRAL_STEPS * ZTOP);
    walked.push(walked[k - 1] + Math.hypot(rise, turn * radius));
  }
  const length = walked[SPIRAL_STEPS];
  /** The share of the turns, and of the height, after a stretch of track. */
  function shareAfter(way) {
    if (way <= 0) return way / length;
    if (way >= length) return 1;
    let low = 0, high = SPIRAL_STEPS;
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if (walked[half] <= way) low = half;
      else high = half;
    }
    return (low + (way - walked[low]) / (walked[high] - walked[low])) / SPIRAL_STEPS;
  }
  return {
    length,
    at(way, out = 0, above = 0) {
      const share = shareAfter(way);
      return onSurface(TAU * turns * share, ZTOP * share + above, out);
    },
  };
}

useTree(livingRoom);
