/* The exact part of the scan: moves all LEDs and all phones at once, until the
 * LEDs seen through the phones land where the videos saw them, and the wire
 * between them is a wire. In photogrammetry this is called bundle adjustment.
 *
 * It is a sum of squares to be made small (its "cost"): every reading of an LED,
 * and everything we know about wires and about how people hold phones, asks for
 * something, and each is allowed to be off by its own measure (`sigma`). How the
 * sum is made small is in least-squares.js.
 *
 * Lengths are in LED spacings along the wire, places in the picture in pixels.
 */
import { CAMERA, fromPhone, look, moved, phone } from './camera.js';
import { openLeastSquares } from './least-squares.js';

export { look, phone };

// How far something may be off. In the picture:
const PIXEL = 2;                        // a reading
const NEAREST = 0.5;                    // no LED is nearer to a phone: behind it nothing makes sense
// Of the wire, in parts of the wire between two LEDs:
const STRETCH = 0.06;                   // it does not stretch
const SLACK = 0.45;                     // but it may hang through, or go round a branch
const BEND = 1.1;                       // an LED may sit off the line between its neighbours
const SHAPE = 0.4;                      // a piece of wire against the starting tree's, once that is turned along
const DRIFT = 0.2;                      // an LED against the starting tree, in parts of the tree's height
// Of the phones, in radians: they are held more or less upright.
const ROLL = 0.15, PITCH = 0.4;
// Of the lens, as logarithms:
const USUAL_LENS = 0.8, LENS = 0.25;    // the focal length by the picture's long side: usual for a phone, and how much it varies
const SAME_LENS = 0.03;                 // all videos come from the same phone, as a rule

// How the damping of the steps goes: down after a good step, up after a bad one.
const DAMPING = { first: 1e-3, least: 1e-7, better: 5, worse: 10 };
const MOST_TRIES = 8;                   // for one step
const WORTH_IT = 1e-4;                  // a step that gains less than this part of the cost was the last one

/**
 * tree   { X: places [x, y, z, x, y, z, ...], shape: the starting tree's, the same way,
 *          sizes: LEDs per string, wire: the wire between two LEDs of each string }
 * cams   the phones, see camera.js
 * seen   for each phone its readings: { ids, u, v }, u and v from the middle of the picture
 * spread how many pixels off a reading may be and still pull with full force
 * steps  how many steps at most
 * hold   true: the LEDs stay, only the phones move
 * long   the long side of the pictures
 *
 * Changes X and cams in place; returns the cost.
 */
export function adjust(tree, cams, seen, { spread, steps, hold = false, long = 960 }) {
  const coordinates = tree.X.length;
  const others = CAMERA.unknowns * cams.length + 1;            // the last one is the lens they have in common
  const equations = openLeastSquares({ coordinates, others, hold });
  const strings = stringsOf(tree);
  let sharedFocal = cams.reduce((sum, cam) => sum + cam.f, 0) / cams.length;
  let damping = DAMPING.first;

  /** What a state costs. With `fill` the equations for the next step are set up on the way. */
  function costOf(state, { fill = false } = {}) {
    if (fill) equations.clear();
    const wishes = openWishes(fill ? equations : null);
    const lens = coordinates + others - 1;
    state.cams.forEach((cam, k) => {
      const first = coordinates + CAMERA.unknowns * k;
      wishReadings(wishes, cam, first, state.X, seen[k], spread);
      wishUpright(wishes, cam, first);
      wishes.add([first + CAMERA.focal, lens], [1, -1], cam.f - state.sharedFocal, SAME_LENS);
    });
    wishes.add([lens], [1], state.sharedFocal - Math.log(USUAL_LENS * long), LENS);
    if (!hold) for (const string of strings) wishWire(wishes, string, state.X, tree.shape);
    return wishes.cost();
  }
  function after({ leds, phones }) {
    return {
      X: hold ? tree.X : tree.X.map((value, i) => value + leds[i]),
      cams: cams.map((cam, k) => moved(cam, phones, CAMERA.unknowns * k)),
      sharedFocal: sharedFocal + phones[others - 1],
    };
  }
  function goTo(state) {
    if (!hold) tree.X.set(state.X);
    state.cams.forEach((cam, k) => Object.assign(cams[k], cam));
    sharedFocal = state.sharedFocal;
  }
  /** Takes one step, and a smaller one if it leads up instead of down. Returns the new cost, null if none leads down. */
  function step(cost) {
    equations.keep();
    for (let tries = 0; tries < MOST_TRIES; tries++) {
      if (tries > 0) equations.restore();
      const change = equations.solve(damping), next = change && after(change), nextCost = next ? costOf(next) : Infinity;
      if (nextCost < cost) {
        goTo(next);
        damping = Math.max(DAMPING.least, damping / DAMPING.better);
        return nextCost;
      }
      damping *= DAMPING.worse;
    }
    return null;
  }

  let cost = costOf({ X: tree.X, cams, sharedFocal }, { fill: true });
  for (let count = 1; count <= steps; count++) {
    const nextCost = step(cost);
    if (nextCost === null) return cost;
    const gain = cost - nextCost;
    if (gain <= WORTH_IT * cost) return nextCost;
    cost = nextCost;
    if (count < steps) costOf({ X: tree.X, cams, sharedFocal }, { fill: true });
  }
  return cost;
}

/** Each string: { first, count: its LEDs, wire: between two of them, drift: how far they may get from the start }. */
function stringsOf({ sizes, wire, shape }) {
  let first = 0;
  const strings = sizes.map((count, s) => {
    const string = { first, count, wire: wire[s] };
    first += count;
    return string;
  });
  const drift = DRIFT * Math.max(...strings.map(string => heightOf(shape, string)));
  return strings.map(string => ({ ...string, drift }));
}
function heightOf(shape, { first, count }) {
  const heights = Array.from({ length: count }, (_, i) => shape[3 * (first + i) + 2]);
  return Math.max(3, Math.max(...heights) - Math.min(...heights));
}

/** Adds up what everything asked for costs, and hands it on to the equations if there are any. */
function openWishes(equations) {
  let cost = 0;
  return {
    cost: () => cost,
    /** `value` should be 0 and may be `sigma` off; `factors` say how it changes with each of the `unknowns`. */
    add(unknowns, factors, value, sigma) {
      cost += (value / sigma) ** 2;
      equations?.add(unknowns, factors, value, 1 / (sigma * sigma));
    },
    /** One that costs less than its square, in several parts: `parts()` gives { factors, value } of each. */
    addWeighed(unknowns, itsCost, weight, parts) {
      cost += itsCost;
      if (equations) for (const { factors, value } of parts()) equations.add(unknowns, factors, value, weight);
    },
  };
}

// ------------------------------------------------------ what the videos saw
/** Every LED should be where this phone saw it. A misread number lands far off:
 * the farther, the less it pulls (Cauchy's loss, by weighing each reading anew at every step). */
function wishReadings(wishes, cam, firstOfCam, X, { ids, u, v }, spread) {
  const focal = Math.exp(cam.f), ofCam = Array.from({ length: CAMERA.unknowns }, (_, i) => firstOfCam + i);
  ids.forEach((id, r) => {
    const place = 3 * id, [right, down, ahead] = fromPhone(cam, X, place), depth = Math.max(NEAREST, ahead);
    const offU = focal * right / depth - u[r], offV = focal * down / depth - v[r];
    const off = (offU * offU + offV * offV) / (spread * spread);
    const cost = (spread / PIXEL) ** 2 * Math.log1p(off), weight = 1 / (1 + off) / (PIXEL * PIXEL);
    wishes.addWeighed([place, place + 1, place + 2, ...ofCam], cost, weight, () => [
      { factors: pictureSlopes(cam.R, focal, [right, down, depth], 0), value: offU },
      { factors: pictureSlopes(cam.R, focal, [right, down, depth], 1), value: offV },
    ]);
  });
}
/** How the place of an LED in the picture changes (axis 0: u, 1: v) with its own x, y
 * and z, and with the unknowns of the phone. `seen` is the LED as the phone has it. */
function pictureSlopes(R, focal, seen, axis) {
  const [right, down, depth] = seen, off = seen[axis];
  // First for a move of the LED to the right, down and ahead ...
  const slopes = [axis === 0 ? focal / depth : 0, axis === 0 ? 0 : focal / depth, -focal * off / (depth * depth)];
  // ... then for one along x, y and z. When the phone moves instead, it is the other way round.
  const [x, y, z] = [0, 1, 2].map(c => slopes[0] * R[c] + slopes[1] * R[3 + c] + slopes[2] * R[6 + c]);
  const turn = cross([right, down, depth], slopes);
  return [x, y, z, ...turn, -x, -y, -z, focal * off / depth];
}
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];

/** A phone is held upright: its right-hand side is level, and it looks more or less level. */
function wishUpright(wishes, { R }, firstOfCam) {
  const turns = [firstOfCam, firstOfCam + 1, firstOfCam + 2];
  const [rightUp, downUp, aheadUp] = [R[2], R[5], R[8]];
  wishes.add(turns, [0, aheadUp, -downUp], rightUp, ROLL);
  wishes.add(turns, [downUp, -rightUp, 0], aheadUp, PITCH);
}

// ------------------------------------------------------ what a wire does
function wishWire(wishes, string, X, shape) {
  const { first, count, wire, drift } = string;
  const last = first + count - 1;
  for (let led = first; led <= last; led++) {
    const here = 3 * led, next = here + 3, before = here - 3;
    // Loosely where the starting tree has it, so the whole does not float away.
    for (let c = 0; c < 3; c++) wishes.add([here + c], [1], X[here + c] - shape[here + c], drift);
    if (led < last) {
      wishLength(wishes, X, here, wire);
      wishShape(wishes, X, shape, string, led);
    }
    if (led > first && led < last) {
      for (let c = 0; c < 3; c++) {
        const offLine = (X[next + c] + X[before + c]) / 2 - X[here + c];
        wishes.add([next + c, here + c, before + c], [0.5, -1, 0.5], offLine, BEND * wire);
      }
    }
  }
}
/** From one LED to the next is as far as the wire between them is long. */
function wishLength(wishes, X, here, wire) {
  const way = [0, 1, 2].map(c => X[here + 3 + c] - X[here + c]), length = Math.hypot(...way) || 1e-6;
  const [x, y, z] = way.map(step => step / length);
  const sigma = wire * (length > wire ? STRETCH : SLACK);
  wishes.add([here, here + 1, here + 2, here + 3, here + 4, here + 5], [-x, -y, -z, x, y, z], length - wire, sigma);
}
/** The piece of wire after an LED looks like the starting tree's, turned the way this part of the tree has turned. */
function wishShape(wishes, X, shape, string, led) {
  const here = 3 * led, [cos, sin] = turnAround(X, shape, string, led);
  const [x, y, z] = [0, 1, 2].map(c => shape[here + 3 + c] - shape[here + c]);
  const wanted = [cos * x - sin * y, sin * x + cos * y, z];
  for (let c = 0; c < 3; c++) {
    const way = X[here + 3 + c] - X[here + c];
    wishes.add([here + 3 + c, here + c], [1, -1], way - wanted[c], SHAPE * string.wire);
  }
}
/** How far the wire around an LED is turned about the trunk against the starting tree: [cos, sin]. */
function turnAround(X, shape, { first, count }, led) {
  let along = 0, across = 0;
  for (let near = Math.max(first, led - 3); near < Math.min(first + count, led + 5); near++) {
    const x = 3 * near, y = x + 1;
    along += X[x] * shape[x] + X[y] * shape[y];
    across += X[y] * shape[x] - X[x] * shape[y];
  }
  const length = Math.hypot(along, across) || 1;
  return [along / length, across / length];
}
