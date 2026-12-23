/* The branches of the fir: each rises a little and sags towards its tip, and
 * carries side twigs that get shorter towards its end. A twig is a slightly
 * sagging line of needles.
 *
 * The order in which chance is drawn makes the tree: another order is another fir.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { CENTER } from './fit.js';
import { tinted } from './solid.js';

const V = THREE.Vector3;
const UP = new V(0, 1, 0);
const TWIG_STEP = 0.0065; // metres between the needles of a twig
const BRANCH_STEP = 0.0075; // and along a branch
const COATED_WOOD = [0.03, 0.05, 0.016];
const BARE_WOOD = [0.035, 0.025, 0.018];
/** The rows of needles on a flat twig: how far to the side they lean, and how far forward. The outer ones are
 * always there, the others only here and there. */
const ROWS = [
  { aside: -1, forward: 0.45, missing: 0 },
  { aside: 1, forward: 0.45, missing: 0 },
  { aside: -0.5, forward: 0.9, missing: 0.7 },
  { aside: 0.5, forward: 0.9, missing: 0.7 },
  { aside: 0, forward: 1.1, missing: 0.4 },
];

/** `tree` is one of FIRS (kinds.js), `top` its height and `radiusAt(y)` how far its branches reach. `apart` and
 * `long` make the needles fewer and larger on a wide tree. `needles` as in needles.js, `between(a, b)` is a random
 * number between the two, and `addWood(geometry)` takes what is no needle. */
export function openBranches({ tree, top, radiusAt, apart, long, needles, random, between, addWood }) {
  // Used again for every needle.
  const side = new V();
  const lift = new V();
  const direction = new V();

  /** How open a spot stands: dark near the trunk, light at the tips. */
  function openness({ x, y, z }) {
    const out = Math.hypot(x - CENTER.x, z - CENTER.z) / Math.max(radiusAt(y), 0.05);
    return Math.min(1, Math.max(0.12, out ** 1.5));
  }
  /** `side` across the direction of a twig; one that goes straight up has none of its own. */
  function takeSide(along) {
    side.crossVectors(along, UP);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
  }
  function jitter() {
    direction.x += between(-0.15, 0.15);
    direction.y += between(-0.15, 0.15);
    direction.z += between(-0.15, 0.15);
    direction.normalize();
  }

  // ---------------------------------------------------------------- needles
  // needles.add() turns `side` along with each needle, so the rows are not even: that is the look.
  function brushAround(point, along, length, { colour, shade, ao }) {
    let turn = between(0, 2 * Math.PI);
    for (let k = 0; k < 4; k++, turn += Math.PI / 2) {
      side.crossVectors(along, UP).normalize();
      direction.copy(along).multiplyScalar(0.75);
      direction.addScaledVector(side, Math.cos(turn)).addScaledVector(lift, 0.8 * Math.sin(turn) + 0.15);
      jitter();
      needles.add(point, direction, length, { colour, shade: shade * between(0.8, 1.2), ao, side });
    }
  }
  /** Two flat rows on the sides and a shorter row lying forward on top, so the twig looks full. */
  function flatRows(point, along, length, { colour, shade, ao }) {
    for (const { aside, forward, missing } of ROWS) {
      if (missing && random() < missing) continue;
      const isOnTop = aside === 0;
      direction.copy(along).multiplyScalar(forward);
      direction.addScaledVector(side, Math.sign(aside) * 0.85);
      direction.addScaledVector(lift, isOnTop ? 0.55 : between(-0.05, 0.3));
      jitter();
      const own = length * (isOnTop ? 0.75 : 1);
      needles.add(point, direction, own, { colour, shade: shade * between(0.8, 1.2), ao, side });
    }
  }

  // ------------------------------------------------------------------ twigs
  /** A twig from `start` in the direction `first`. Longer ones fork again, in the same flat spray; `isFork`: it is
   * such a fork. Returns where its tip is. */
  function twig(start, first, { length, sag, colour, shade, isFork = false }) {
    const point = start.clone();
    const along = first.clone().normalize();
    const step = TWIG_STEP * apart;
    let nextFork = 0.025 + 0.015 * random();
    let flip = random() < 0.5 ? 1 : -1;
    for (let done = 0; done < length; done += step) {
      if (!isFork && length > 0.11 && done > nextFork && done < length - 0.04) {
        takeSide(along);
        const fork = along.clone().multiplyScalar(0.6);
        fork.addScaledVector(side, flip * 0.8);
        fork.y += between(-0.15, 0.2);
        fork.normalize();
        twig(point, fork, { length: 0.45 * (length - done) + 0.04, sag, colour, shade, isFork: true });
        flip = -flip;
        nextFork += 0.04 * between(0.8, 1.3);
      }
      takeSide(along);
      lift.crossVectors(side, along).normalize();
      const ao = openness(point);
      const longest = (tree.needle + 0.01 * random()) * long;
      const shorter = 0.55 + 0.45 * Math.min(1, (length - done) / 0.06); // towards the tip
      const put = tree.brush ? brushAround : flatRows;
      put(point, along, longest * shorter, { colour, shade, ao });
      point.addScaledVector(along, step);
      along.y -= sag * step;
      along.normalize();
    }
    return point;
  }

  // --------------------------------------------------------------- branches
  /** The wood of a branch through these points, getting thinner from `thick` to `thin`. */
  function stem(points, thick, thin) {
    for (let i = 0; i + 1 < points.length; i++) {
      const thickAt = k => thin + (thick - thin) * (1 - k / points.length);
      const piece = new THREE.CylinderGeometry(thickAt(i + 1), thickAt(i), 1, 4, 1, true).toNonIndexed();
      const middle = points[i]
        .clone()
        .add(points[i + 1])
        .multiplyScalar(0.5);
      const way = points[i + 1].clone().sub(points[i]);
      const turned = new THREE.Quaternion().setFromUnitVectors(UP, way.clone().normalize());
      piece.applyMatrix4(new THREE.Matrix4().compose(middle, turned, new V(1, way.length(), 1)));
      addWood(tinted(piece, tree.coat ? COATED_WOOD : BARE_WOOD));
    }
  }
  /** Needles straight on a branch: all around it, or a few at its sides. */
  function coat(point, along, aside, { colour, shade, ao }) {
    let turn = between(0, 2 * Math.PI);
    for (let k = 0; k < 4; k++, turn += Math.PI / 2) {
      direction.copy(along).multiplyScalar(0.8);
      direction.addScaledVector(aside, Math.cos(turn)).addScaledVector(UP, Math.sin(turn));
      direction.y += between(-0.1, 0.1);
      direction.normalize();
      needles.add(point, direction, tree.needle * between(0.8, 1.1), { colour, shade, ao, side });
    }
  }
  function sparseRows(point, along, aside, { colour, shade, ao }) {
    for (const sign of [-1, 1]) {
      direction.copy(along).multiplyScalar(0.5);
      direction.addScaledVector(aside, sign * 0.85).normalize();
      direction.y += between(-0.1, 0.25);
      direction.normalize();
      needles.add(point, direction, tree.needle, { colour, shade, ao, side });
    }
  }
  /** Whether there are needles on the branch itself, `done` metres from the trunk: its start is bare. */
  function hasNeedles(done) {
    if (!tree.coat) return done > 0.08;
    return done > 0.03 && Math.round(done / BRANCH_STEP) % Math.round(apart) === 0;
  }
  /** A branch from the trunk at the height `y`, in the direction `angle`. `isSmall`: one between the whorls.
   * Returns where its tip is. */
  function branch(y, angle, length, isSmall) {
    const low = 1 - (y - 0.25) / (top - 0.25);
    const rise = tree.rise(low) + between(-0.1, 0.1);
    const sag = tree.sag(low);
    const colour = tree.greens[Math.floor(random() * tree.greens.length)];
    const shade = between(0.75, 1.25);
    const out = new V(Math.cos(angle), 0, Math.sin(angle));
    const along = out.clone().multiplyScalar(Math.cos(rise)).setY(Math.sin(rise));
    const point = new V(CENTER.x, y, CENTER.z).addScaledVector(out, 0.03);
    const points = [point.clone()];
    const every = (isSmall ? 0.045 : tree.every) * apart;
    let done = 0;
    let nextTwig = between(0.06, 0.12);
    let flip = random() < 0.5 ? 1 : -1;
    let wander = between(-0.4, 0.4);

    function sideTwig(aside) {
      const left = 1 - done / length;
      const own = (isSmall ? 0.24 : tree.twigs) * length * left ** 0.6 + 0.07;
      const first = along.clone().multiplyScalar(0.6);
      first.addScaledVector(aside, flip * 0.8).normalize();
      first.y += between(-0.18, 0.22);
      first.normalize();
      twig(point, first, { length: own, sag: between(0.1, 0.7), colour, shade });
      flip = -flip;
      nextTwig += every * between(0.7, 1.3);
    }
    while (done < length) {
      const aside = new V().crossVectors(along, UP).normalize();
      if (done > nextTwig && done < length - 0.03) sideTwig(aside);
      if (hasNeedles(done)) {
        const put = tree.coat ? coat : sparseRows;
        put(point, along, aside, { colour, shade, ao: openness(point) });
      }
      point.addScaledVector(along, BRANCH_STEP);
      done += BRANCH_STEP;
      along.addScaledVector(aside, wander * BRANCH_STEP);
      wander += between(-0.6, 0.6) * BRANCH_STEP * 10;
      wander *= 0.98;
      // Sag, then the tip turns up a little at the very end.
      along.y -= sag * BRANCH_STEP * (done / length < 0.7 ? 1 : -2.2);
      along.normalize();
      if (Math.round(done / BRANCH_STEP) % 8 === 0) points.push(point.clone());
    }
    points.push(point.clone());
    if (!isSmall) stem(points, (tree.coat ? 0.005 : 0.008) * (0.5 + 0.5 * low), tree.coat ? 0.001 : 0.002);
    twig(point, along, { length: 0.08, sag: -0.5, colour, shade: shade * 1.2 }); // a lighter young shoot at the tip
    return point;
  }
  return { twig, branch };
}
