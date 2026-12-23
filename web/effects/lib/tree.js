/* Where each LED sits on the tree. Any layout is moved onto the trunk and
 * scaled to the standard tree, so an effect always works on a tree of the same
 * height, whatever the number of strings and LEDs.
 */
import livingRoom from '../../trees/living_room.js';
import { TAU, clamp, distance, mod } from './math.js';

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
/** LEDs in a standard string: what patterns along the wire are made for. */
const STANDARD_LEDS = 200;
/** How far a place on the standard tree is from the nearest LED, on average. */
const STANDARD_GAP = 1.06;
/** More LEDs than anybody hangs on a tree; a file with more is a mistake or a trap. */
const MOST_LEDS = 10000;

/** For each string its LEDs. @type {Led[][]} */
export let strings = [];
/** The LEDs of all strings in one row; bulbId() is the place in it. @type {Led[]} */
export let allLeds = [];
/** LEDs all over the tree, whichever string is being drawn: the first string
 * if it climbs all the way, else all of them. @type {Led[]} */
export let landmarks = [];
/** How far the farthest LED is from the trunk. */
export let REACH = 0;
/** On a sparse tree a small light would vanish between the LEDs, so there it
 * grows: this is added to the square of its size. 0 on the standard tree. */
let widening = 0;
let firstNumbers = [];      // the number of each string's first LED
let spacings = [];          // the average distance between neighbours on each string
let isBesideFirst = [];     // for each string: does it go up the tree together with the first?
let radii = [];             // the tree's radius at 101 heights
const spirals = new Map();  // the tracks that were asked for, by their turns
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

/** Puts a layout into use. A bad one is refused, and the tree stays as it was. */
export function useTree(layout) {
  strings = standard(layout);
  allLeds = strings.flat();
  firstNumbers = strings.map((_, k) => strings.slice(0, k).reduce((sum, s) => sum + s.length, 0));
  spacings = strings.map(spacingOf);
  isBesideFirst = strings.map(s => climbsLike(s, strings[0]));
  const heights = strings[0].map(led => led.z), climbs = Math.max(...heights) - Math.min(...heights);
  landmarks = climbs > 0.75 * ZTOP ? strings[0] : allLeds;
  REACH = Math.max(...allLeds.map(fromTrunk));
  radii = Array.from({ length: 101 }, (_, percent) => averageRadius(percent / 100 * ZTOP));
  widening = 0.4 * Math.max(0, averageGap() ** 2 - (1.15 * STANDARD_GAP) ** 2);
  spirals.clear();
  followers.forEach(follow => follow());
}
/** Runs when another tree comes into use: to forget what was worked out from the old one. */
export function onNewTree(forget) {
  followers.push(forget);
}

const fromTrunk = ({ x, y }) => Math.hypot(x, y);
function spacingOf(leds) {
  const all = leds.slice(1).reduce((sum, led, i) => sum + distance(led, leds[i]), 0);
  return all / Math.max(1, leds.length - 1) || 1;
}
function climbsLike(leds, others) {
  if (leds.length !== others.length) return false;
  return leds.reduce((sum, led, i) => sum + Math.abs(led.z - others[i].z), 0) / leds.length < 0.2 * ZTOP;
}
/** How far the LEDs around a height are from the trunk: the nearer in height, the more they count. */
function averageRadius(z) {
  let sum = 0, weight = 0;
  for (const led of allLeds) {
    const counts = Math.exp(-0.5 * ((led.z - z) / (0.07 * ZTOP)) ** 2);
    sum += counts * fromTrunk(led);
    weight += counts;
  }
  return sum / weight;
}
/** How far places all over the surface are from the nearest LED, on average. */
function averageGap() {
  const PLACES = 200, GOLDEN_ANGLE = 2.39996;      // turned by this each time, they lie evenly
  let sum = 0;
  for (let k = 0; k < PLACES; k++) {
    const point = onSurface(GOLDEN_ANGLE * k, (k + 0.5) / PLACES * ZTOP);
    sum += Math.min(...allLeds.map(led => distance(led, point)));
  }
  return sum / PLACES;
}

// ------------------------------------------------------------- the string being drawn
const stringOf = settings => (settings.string || 1) - 1;
/** The LEDs of the string being drawn. @returns {Led[]} */
export const placesOf = settings => strings[stringOf(settings)];
/** An LED's number over all strings, from 0. */
export const bulbId = (settings, index) => firstNumbers[stringOf(settings)] + index;
/** Where the chance of a bulb begins: it has this number and the four after it for itself. */
export const ownNumber = (settings, index) => settings.seed * 1000 + bulbId(settings, index) * 5;
/** For effects that take every string for a copy of the first, wound beside
 * it: the first string's LEDs if that is so, else the string's own. */
export const likeFirst = settings => (isBesideFirst[stringOf(settings)] ? strings[0] : placesOf(settings));

/** The wire, for effects that run along it. LEDs count as one `step` of wire
 * each, less where they are packed closer than on the standard tree. Patterns
 * are painted on a stretch of `size` LEDs, `length` steps of wire: 200 or some
 * more. repeat() puts it on the string, over and over on a long one; a short
 * one shows its beginning. */
export function wire(settings) {
  const leds = placesOf(settings).length, step = Math.min(1, spacings[stringOf(settings)]);
  const laps = Math.max(1, Math.round(leds * step / STANDARD_LEDS));
  const size = Math.ceil(Math.max(leds / laps, STANDARD_LEDS / step));
  return { step, size, length: size * step };
}
export const repeat = (settings, pattern) => placesOf(settings).map((_, i) => pattern[i % pattern.length]);

// -------------------------------------------------------------------- points in the tree
/** The size to paint a light with: small ones grow most, large ones hardly. */
export const wide = size => (widening ? Math.sqrt(size * size + widening) : size);
/** The tree's radius at a height: a smooth average of the LEDs around that
 * height, on all strings. Neighbouring LEDs sit now outside, now deep between
 * the branches, so following single LEDs would throw everything that moves
 * along the surface in and out from frame to frame. */
export function radiusAt(z) {
  const percent = clamp(z / ZTOP * 100, 0, 100), below = Math.min(99, Math.floor(percent));
  return radii[below] + (radii[below + 1] - radii[below]) * (percent - below);
}
/** A point at a distance from the trunk, inside the tree or outside. @returns {Point} */
export const pointAt = (angle, radius, z) => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), z });
/** A point on the surface of the tree, `out` spacings outside it. @returns {Point} */
export const onSurface = (angle, z, out = 0) => pointAt(angle, radiusAt(z) + out, z);
/** A point in the middle of the tree: onTrunk(ZTOP) is its tip. @returns {Point} */
export const onTrunk = z => ({ x: 0, y: 0, z });
/** How far a place is from the middle of the tree in a direction; below 0 it is on the other side. */
export const fromMiddle = (place, direction) =>
  place.x * direction.x + place.y * direction.y + (place.z - ZTOP / 2) * direction.z;
/** A place on the surface by chance, { angle, z, point }: as likely here as there, so
 * more often low down, where the tree is wide. `top` and `foot` say which part of
 * the surface, counted from the tip (0) to the foot (1). */
export function somewhere(chance, top = 0.05, foot = 0.9) {
  const angle = chance.uniform(0, TAU), z = ZTOP * (1 - Math.sqrt(chance.uniform(top, foot)));
  return { angle, z, point: onSurface(angle, z) };
}

const SPIRAL_STEPS = 240;
/** A track winding round the tree from the foot to the tip, so many times. On a
 * cone an even angle is not an even pace: here `at(distance)` is the point after
 * so many LED spacings of track, `length` the whole way. `out` and `above` put
 * something beside the track. Before the start it goes on below the tree. */
export function spiral(turns) {
  if (!spirals.has(turns)) spirals.set(turns, track(turns));
  return spirals.get(turns);
}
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
