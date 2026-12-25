/* Made-up scans of a known tree, to see how close the solver gets: phones
 * around the tree, and what a video from there would tell. All without a video;
 * made-up-film.js makes those, too.
 */
import { look, phone } from '../../server/scan/worker/camera.js';
import { Random } from '../../shared/math/random.js';

export const WIDTH = 540;
export const HEIGHT = 960;
const FOCAL = 0.76 * HEIGHT;
const DEGREE = Math.PI / 180;

export const pointsOf = layout => layout.strings.flatMap(string => string.points);

/** Phones held by hand around a tree: from these sides (degrees), so many tree heights away. */
export function phonesAround(layout, sides, { away = 1.6, seed = 1 } = {}) {
  const chance = Random(seed);
  const points = pointsOf(layout);
  const high = Math.max(...points.map(([, , z]) => z));
  const wide = 2 * Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
  const size = Math.max(high, wide * 1.2);
  const aLittleBeside = () => chance.uniform(-0.04, 0.04) * size;
  return sides.map(side => {
    const from = side * DEGREE + chance.uniform(-0.08, 0.08);
    const distance = size * away * chance.uniform(0.9, 1.15);
    const centre = [aLittleBeside(), aLittleBeside(), high * chance.uniform(0.45, 0.8)];
    const level = phone(from + Math.PI, centre, distance, FOCAL);
    const down = Math.atan2(level.C[2] - high / 2, distance);
    return tipped(level, { down, roll: chance.uniform(-0.06, 0.06) });
  });
}
/** Looking so far down, and turned a little on its side. */
function tipped(camera, { down, roll }) {
  const { R } = camera;
  const [right, below, ahead] = [R.slice(0, 3), R.slice(3, 6), R.slice(6)];
  const lowered = turnRows(below, ahead, down);
  const rolled = turnRows(right, lowered.first, -roll);
  return { ...camera, R: [...rolled.first, ...rolled.second, ...lowered.second] };
}
/** Two rows of a rotation matrix after a turn about the third. */
function turnRows(first, second, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    first: first.map((value, i) => cos * value - sin * second[i]),
    second: second.map((value, i) => cos * value + sin * first[i]),
  };
}

/** Which LEDs a phone sees, each true or false: most in front, few of those behind the branches. */
export function visible(layout, camera, chance, { front = 0.85, behind = 0.22 } = {}) {
  const [phoneX, phoneY] = camera.C;
  const phoneAway = Math.hypot(phoneX, phoneY);
  return pointsOf(layout).map(([x, y]) => {
    const away = Math.hypot(x, y) || 1;
    // 1: just between the trunk and the phone. -1: behind the trunk.
    const towardsPhone = (x * phoneX + y * phoneY) / (away * phoneAway);
    return chance.random() < (towardsPhone > -0.15 ? front : behind);
  });
}

/** What server/scan/worker/decode.js would read from a video: places a little off, and some wrong numbers. */
export function viewOf(layout, camera, { seed = 1, noise = 0.8, wrong = 0.03, ...seen } = {}) {
  const chance = Random(seed * 77 + 5);
  const points = pointsOf(layout);
  const flat = points.flat();
  const jitter = () => noise * (chance.uniform(-1, 1) + chance.uniform(-1, 1) + chance.uniform(-1, 1));
  const read = new Map(); // of two with the same number the later one counts
  visible(layout, camera, chance, seen).forEach((isSeen, led) => {
    if (!isSeen) return;
    const [right, down] = look(camera, flat, 3 * led);
    const id = chance.random() < wrong ? chance.randrange(points.length) : led;
    const u = right + WIDTH / 2 + jitter();
    const v = down + HEIGHT / 2 + jitter();
    const isInPicture = u >= 0 && v >= 0 && u < WIDTH && v < HEIGHT;
    if (isInPicture) read.set(id, { id, u, v });
  });
  return {
    leds: points.length,
    width: WIDTH,
    height: HEIGHT,
    cycles: 3,
    points: [...read.values()].sort((a, b) => a.id - b.id),
    maybe: [],
    shake: 0.1,
    lost: 0,
    room: 10,
  };
}

// ----------------------------------------------------- how close it came
const inOrder = numbers => [...numbers].sort((a, b) => a - b);
const middleOf = numbers => inOrder(numbers)[Math.floor(numbers.length / 2)];
const AXES = [0, 1, 2];
const minus = (point, other) => AXES.map(axis => point[axis] - other[axis]);

function meanOf(points) {
  return AXES.map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
}
/** The turn about the trunk, the scale and the move that bring `points` closest to `targets`: a function
 * for one point, and the scale. */
function bestFit(points, targets) {
  const middle = meanOf(points);
  const targetMiddle = meanOf(targets);
  let along = 0;
  let across = 0;
  let upright = 0;
  let size = 0;
  points.forEach((point, i) => {
    const [x, y, z] = minus(point, middle);
    const [targetX, targetY, targetZ] = minus(targets[i], targetMiddle);
    along += x * targetX + y * targetY;
    across += x * targetY - y * targetX;
    upright += z * targetZ;
    size += x * x + y * y + z * z;
  });
  const length = Math.hypot(along, across) || 1;
  const cos = along / length;
  const sin = across / length;
  const scale = (length + upright) / size;
  function fitted(point) {
    const [x, y, z] = minus(point, middle);
    return [
      scale * (cos * x - sin * y) + targetMiddle[0],
      scale * (sin * x + cos * y) + targetMiddle[1],
      scale * z + targetMiddle[2],
    ];
  }
  return { fitted, scale };
}
/** Between two neighbours on the wire. */
function usualGap(layout) {
  const gaps = layout.strings.flatMap(({ points }) =>
    points.slice(1).map((point, i) => Math.hypot(...minus(point, points[i]))),
  );
  return middleOf(gaps) || 1;
}

const ROUNDS = 3;
/** How far a layout is from the true one, in LED spacings of the true one, once it is
 * turned, moved and scaled onto it: { median, most (90%), scale, each }. */
export function compare(layout, truth) {
  const points = pointsOf(layout);
  const targets = pointsOf(truth);
  let isKept = targets.map(() => true);
  let off = [];
  let scale = 1;
  // From the second round on without the ones that are far off, which would pull all the others along.
  for (let round = 0; round < ROUNDS; round++) {
    const onlyKept = (_, i) => isKept[i];
    const fit = bestFit(points.filter(onlyKept), targets.filter(onlyKept));
    scale = fit.scale;
    off = points.map((point, i) => Math.hypot(...minus(fit.fitted(point), targets[i])));
    const limit = 3 * middleOf(off);
    isKept = off.map(distance => distance <= limit);
  }
  const gap = usualGap(truth);
  const each = off.map(distance => distance / gap);
  const sorted = inOrder(each);
  return {
    median: middleOf(each),
    most: sorted[Math.floor(0.9 * (targets.length - 1))],
    scale,
    each,
  };
}

/** Trees as different as people's: the settings of shared/trees/natural.js, where the videos are taken from, and for some
 * how many LEDs of each string share a colour. */
export const TREES = {
  '2x200, as ours': { tree: { leds: [200, 200], turns: 7.5, seed: 21 }, sides: [-60, -20, 25, 60] },
  '1x100, few turns': { tree: { leds: [100], turns: 4, seed: 22 }, sides: [-50, 0, 50] },
  '3x100 from the top': { tree: { leds: [100, 100, 100], turns: 5, from: 'top', seed: 23 }, sides: [-60, -20, 20, 60] },
  '1x500, dense': { tree: { leds: [500], turns: 14, seed: 24, clockwise: true }, sides: [-60, -20, 20, 60] },
  '2x150 stacked': {
    tree: { leds: [150, 150], stacked: true, turns: 11, seed: 25, clockwise: true },
    sides: [-55, -15, 30, 65],
  },
  '1x375, two share a colour': {
    tree: { leds: [375], turns: 9, seed: 28 },
    sides: [-60, -20, 25, 60],
    sharing: [2],
  },
  '300 and 100, two share': {
    tree: { leds: [300, 100], turns: 8, seed: 29, clockwise: true },
    sides: [-55, -15, 30, 65],
    sharing: [2, 1],
  },
  '1x50, wide': { tree: { leds: [50], turns: 3, seed: 26, width: 0.8 }, sides: [-45, 10, 60] },
  '2x500, tall': {
    tree: { leds: [500, 500], turns: 13, seed: 27, width: 0.36, from: 'top', clockwise: true },
    sides: [-70, -35, 0, 35, 70],
  },
};
