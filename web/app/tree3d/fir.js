/* The fir, drawn branch by branch like a real one: whorls of branches around
 * the trunk, rising a little and sagging at the tip; each a flat spray of side
 * twigs, every twig covered in needles.
 *
 * It takes a moment (some 230 000 needles), so it runs in a worker of its own
 * (fir-worker.js) and hands the tree over in pieces. No
 * page and no graphics card is needed here, only numbers.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { openBranches } from './branches.js';
import { CENTER } from './fit.js';
import { FIRS } from './kinds.js';
import { openNeedles } from './needles.js';
import { merged, tinted } from './solid.js';

/** A wide tree would get many more needles than a phone can draw: from this many
 * on it gets fewer, larger ones. That is wider than most, so usually nothing changes. */
const MOST_NEEDLES = 0.28;
const SEED = 415870660;
const BAUBLES = 18;
const BAUBLE_RED = [0.45, 0.025, 0.035];
const BAUBLE_GOLD = [0.5, 0.36, 0.14];

/** Random numbers that are the same every time, so the fir is too (mulberry32). */
function seeded(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Trunk, stand and the ornament on the top. */
function* trunkOf(top) {
  for (const [geometry, y, colour] of [
    [new THREE.CylinderGeometry(0.015, 0.04, top, 8), top / 2, [0.06, 0.04, 0.028]],
    [new THREE.CylinderGeometry(0.16, 0.18, 0.14, 16), 0.07, [0.06, 0.05, 0.045]],
    [new THREE.ConeGeometry(0.025, 0.2, 10), top + 0.13, [0.5, 0.04, 0.05]],
    [new THREE.SphereGeometry(0.035, 12, 8), top + 0.02, [0.5, 0.04, 0.05]],
  ]) {
    const part = geometry.toNonIndexed();
    part.translate(CENTER.x, y, CENTER.z);
    yield tinted(part, colour);
  }
}
/** A bauble that hangs near the tip of a branch. */
function baubleAt({ x, y, z }, colour) {
  const back = 0.88;
  const ball = new THREE.SphereGeometry(0.03, 14, 10).toNonIndexed();
  ball.translate(CENTER.x + (x - CENTER.x) * back, y - 0.05, CENTER.z + (z - CENTER.z) * back);
  return tinted(ball, colour);
}
/** The same places, x, y, z in a row, in a room that is `factor` times as large around the foot of the trunk. */
const scaled = (places, factor) =>
  places.map((v, i) => (i % 3 === 1 ? v * factor : CENTER.x + (v - CENTER.x) * factor));

/** Grows the fir and yields its pieces: { needles, solid }, either may be
 * missing. `shape` as from fit(), `leds` holds every LED's x, y, z in a row, `kind` is one of FIRS. */
export function* growFir({ top: wholeTop, radius, size = 1 }, leds, { kind = 'nordmann', baubles = true } = {}) {
  // A small tree grows as a large one, and is made smaller when it is done.
  const top = wholeTop / size;
  const widest = radius / size;
  const places = size === 1 ? leds : leds.map((v, i) => (i % 3 === 1 ? v / size : CENTER.x + (v - CENTER.x) / size));
  const tree = FIRS[kind];
  const coarse = Math.max(1, (tree.many * widest ** 2 * top) / 1.9 / MOST_NEEDLES);
  const random = seeded(SEED);
  const between = (a, b) => a + (b - a) * random();
  const radiusAt = y => Math.max(0.03, widest * Math.max(0, 1 - (y - 0.22) / (top - 0.18)) ** tree.round);
  const needles = openNeedles(places, { size, thick: 0.0024 * coarse ** 0.45 });
  let wood = [];
  const { twig, branch } = openBranches({
    tree,
    top,
    radiusAt,
    apart: coarse ** 0.5,
    long: coarse ** 0.2,
    needles,
    random,
    between,
    addWood: geometry => wood.push(geometry),
  });

  /** What has grown since the last call. */
  function piece() {
    const out = { needles: needles.take(), solid: wood.length ? merged(wood) : null };
    wood = [];
    if (size === 1) return out;
    for (const part of [out.needles, out.solid]) if (part) part.position = scaled(part.position, size);
    return out;
  }
  /** How far the LEDs beside a low whorl are from the trunk: its branches carry them. */
  function skirt(y) {
    if (!tree.skirt || y >= 0.5) return 0;
    let far = 0;
    for (let i = 0; i < places.length; i += 3) {
      if (Math.abs(places[i + 1] - y - 0.05) >= 0.12) continue;
      far = Math.max(far, Math.hypot(places[i] - CENTER.x, places[i + 2] - CENTER.z));
    }
    return 0.96 * far;
  }
  /** A whorl of branches at the height `y`. Returns their tips. */
  function whorl(y) {
    const reach = Math.max(radiusAt(y), skirt(y));
    const spread = 1 - 0.12 * Math.max(0, 1 - (y - 0.3) / 0.5); // the lowest a little shorter, so their LEDs show
    const count = Math.max(4, Math.round(4 + reach * tree.crowd));
    const turn = between(0, Math.PI * 2);
    const tips = [];
    for (let j = 0; j < count; j++) {
      const angle = turn + ((j + between(-0.3, 0.3)) / count) * Math.PI * 2;
      tips.push(branch(y + between(-0.015, 0.015), angle, reach * spread * between(0.82, 1.12) + 0.03, false));
    }
    // Smaller branches between the whorls fill the gaps: many below, none in
    // the top third, where the tiers show as on a real fir.
    const fillers = y > tree.until * top ? 0 : Math.round(count * tree.filled);
    const above = y + tree.tiers / 2 - 0.0005;
    if (above >= top - 0.1) return tips;
    for (let j = 0; j < fillers; j++) {
      branch(above, between(0, Math.PI * 2), radiusAt(above) * between(0.5, 0.8), true);
    }
    return tips;
  }

  wood.push(...trunkOf(top));
  yield piece();
  const tips = [];
  for (let y = tree.from; y < top - 0.05; y += tree.tiers + between(-0.01, 0.01)) {
    const own = whorl(y);
    if (y >= 0.3) tips.push(...own); // a bauble needs room below
    yield piece();
  }
  // The leader at the top, and baubles hanging from branch tips.
  const leader = new THREE.Vector3(CENTER.x, top - 0.1, CENTER.z);
  twig(leader, new THREE.Vector3(0, 1, 0), { length: 0.2, sag: 0, colour: tree.greens[0], shade: 1.1 });
  for (let k = 0; baubles && k < BAUBLES; k++) {
    const tip = tips[Math.floor(random() * tips.length)];
    wood.push(baubleAt(tip, k % 3 ? BAUBLE_RED : BAUBLE_GOLD));
  }
  yield piece();
}
