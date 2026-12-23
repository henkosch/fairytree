/* The fir, drawn branch by branch like a real one: whorls of branches around
 * the trunk, rising a little and sagging at the tip; each a flat spray of side
 * twigs, every twig covered in needles.
 *
 * It takes a moment (some 230 000 needles), so it runs in a worker of its own
 * (fir-worker.js) and hands the tree over in pieces. No
 * page and no graphics card is needed here, only numbers.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { sizeOf } from './size.js';

/** Where the trunk stands: in the corner of the room, in metres. */
export const CENTER = { x: 0.95, z: 0.95 };
const FLOOR = 0.3; // the lowest LED's height
export const HEIGHT = 1.48; // from the lowest LED to the highest, if nobody says otherwise
/** How far forward a needle leans, by the row it stands in: 0 on top of the twig, 1 at its sides. */
const FORWARD = { 0: 1.1, 0.5: 0.9, 1: 0.45 };
const REACH = 0.88; // no LED further from the trunk: there is a wall

/** The kinds of trees. `low` in their formulas is 1 for the lowest branch, 0 for the highest.
 *   wide     how far the branches reach, against the LEDs; `round` below 1: fuller in the middle
 *   tiers    metres between two whorls, `crowd` how many branches they have
 *   filled   smaller branches between them, against those of a whorl, up to `until` of the height
 *   rise     how steeply a branch begins, `sag` how much it bends down before its tip turns up
 *   twigs    how long the side twigs are, `every` how close together
 *   needle   their length in metres; `brush`: all around the twig, not in two flat rows
 *   many     how many needles, in millions, a tree of one metre's radius would get
 *   from     where the lowest whorl is, in metres; `skirt`: the lower branches reach the LEDs beside them
 *   coat     needles all around the branches too, so none is bare
 */
export const FIRS = {
  // Branches stand out flat, the upper ones point up, and every tip curves up a
  // little. Nothing hangs. Long needles (2-3.5 cm).
  nordmann: {
    wide: 1,
    round: 1,
    greens: [
      [0.018, 0.062, 0.03],
      [0.022, 0.07, 0.033],
      [0.019, 0.058, 0.04],
    ],
    tiers: 0.085,
    crowd: 8,
    filled: 0.8,
    until: 0.66,
    rise: low => 0.08 + 0.45 * (1 - low) ** 1.5,
    sag: low => 0.25 + 0.35 * low,
    twigs: 0.4,
    every: 0.034,
    needle: 0.026,
    many: 0.75,
    from: 0.3,
  },
  // Narrow, all branches reach up, and the tiers show.
  slim: {
    wide: 0.92,
    round: 1,
    greens: [
      [0.04, 0.09, 0.016],
      [0.048, 0.1, 0.02],
      [0.034, 0.08, 0.018],
    ],
    tiers: 0.08,
    crowd: 14,
    filled: 0.75,
    until: 0.9,
    rise: low => 0.05 + 0.8 * Math.min(1, 2.2 * (1 - low)),
    sag: () => 0.15,
    twigs: 0.42,
    every: 0.024,
    needle: 0.03,
    many: 1.9,
    from: 0.22,
    skirt: true,
    coat: true,
  },
  // A blue spruce: dense and stiff, short needles like a brush.
  spruce: {
    wide: 1.06,
    round: 0.72,
    greens: [
      [0.036, 0.074, 0.08],
      [0.044, 0.084, 0.095],
      [0.03, 0.068, 0.066],
    ],
    tiers: 0.08,
    crowd: 9,
    filled: 0.7,
    until: 0.8,
    rise: low => 0.02 + 0.6 * (1 - low) ** 1.5,
    sag: low => 0.1 + 0.1 * low,
    twigs: 0.4,
    every: 0.042,
    needle: 0.018,
    brush: true,
    many: 1.2,
    from: 0.3,
  },
};

/** Random numbers that are the same every time, so the fir is too (mulberry32). */
function seeded(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places the LEDs in the room, and finds the fir that fits them: just wide
 * enough around the LEDs, which sit in the branches, not at the tips.
 * `strings` as useTree makes them: { height, angle, x, y, z } for each LED; `high`
 * is the height in metres from the lowest LED to the highest, `kind` one of FIRS. */
export function fit(strings, { high = HEIGHT, kind = 'nordmann' } = {}) {
  const all = strings.flat();
  const highest = Math.max(1e-6, ...all.map(L => L.z));
  const widest = Math.max(1e-6, ...all.map(L => Math.hypot(L.x, L.y)));
  const k = Math.min(high / highest, REACH / widest);
  const size = sizeOf(high);
  const top = highest * k + 0.42 * size;
  const need = all
    .map(
      ({ x, y, z }) =>
        (Math.hypot(x, y) * k) / Math.max(0.15, 1 - (FLOOR * size + z * k - 0.22 * size) / (top - 0.18 * size)),
    )
    .sort((a, b) => a - b);
  const radius = Math.min(1, FIRS[kind].wide * Math.max(0.3 * size, 1.08 * need[Math.floor(need.length * 0.9)]));
  // The layout is x, y on the floor and z up; in the drawing y is up. Putting
  // the layout's y along the drawing's x (and x along z) keeps the turns of
  // the string going the same way as on the real tree, not mirrored.
  const leds = strings.map(s =>
    s.map(({ x, y, z }) => new THREE.Vector3(CENTER.x + y * k, FLOOR * size + z * k, CENTER.z + x * k)),
  );
  return { shape: { top, radius, size, center: CENTER }, leds };
}

export function tinted(geometry, colour) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(colour, i * 3);
  geometry.setAttribute('tint', new THREE.BufferAttribute(a, 3));
  return geometry;
}
/** Several geometries as one: { position, normal, tint }. */
function merged(parts) {
  const out = {};
  for (const name of ['position', 'normal', 'tint']) {
    out[name] = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of parts) {
      out[name].set(g.attributes[name].array, at);
      at += g.attributes[name].array.length;
    }
  }
  return out;
}

/** A wide tree would get many more needles than a phone can draw: from this many
 * on it gets fewer, larger ones. That is wider than most, so usually nothing changes. */
const MOST_NEEDLES = 0.28;

/** Grows the fir and yields its pieces: { needles, solid }, either may be
 * missing. `ledPos` holds every LED's x, y, z in a row, `kind` is one of FIRS. */
export function* growFir({ top, radius, size = 1 }, ledPos, { kind = 'nordmann', baubles = true } = {}) {
  // A small tree grows as a large one, and is made smaller when it is done.
  const TOP = top / size;
  const R0 = radius / size;
  if (size !== 1) ledPos = ledPos.map((v, i) => (i % 3 === 1 ? v / size : CENTER.x + (v - CENTER.x) / size));
  const tree = FIRS[kind];
  const coarse = Math.max(1, (tree.many * R0 ** 2 * TOP) / 1.9 / MOST_NEEDLES);
  const apart = coarse ** 0.5;
  const thick = 0.0024 * coarse ** 0.45;
  const long = coarse ** 0.2;
  const random = seeded(415870660);
  const U = (a, b) => a + (b - a) * random();
  const LEDS = ledPos.length / 3;
  const radiusAt = y => Math.max(0.03, R0 * Math.max(0, 1 - (y - 0.22) / (TOP - 0.18)) ** tree.round);
  const V = THREE.Vector3;
  const up = new V(0, 1, 0);
  const a = new V();
  const b = new V();
  const c = new V();
  const side = new V();
  const lift = new V();
  const dir = new V();
  const wide = new V();
  const n = new V();
  const ab = new V();
  const ac = new V();
  const needles = openRows();
  let wood = [];

  // The four nearest LEDs and how strongly each lights this spot: sharp up
  // close, minus the soft part the clusters already give.
  const best = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  // Needles stand close together, so most LEDs need no look: the four nearest
  // of any spot within ROUND of `here` are never further from `here` than its
  // own fourth one and twice ROUND.
  const ROUND = 0.04;
  const here = new V(1e9, 0, 0);
  const far = new Float64Array(LEDS);
  const around = new Uint16Array(LEDS);
  let some = 0;
  function lookAround(p) {
    here.copy(p);
    let d0 = Infinity;
    let d1 = Infinity;
    let d2 = Infinity;
    let d3 = Infinity;
    for (let i = 0; i < LEDS; i++) {
      const dx = ledPos[i * 3] - p.x;
      const dy = ledPos[i * 3 + 1] - p.y;
      const dz = ledPos[i * 3 + 2] - p.z;
      const d = (far[i] = dx * dx + dy * dy + dz * dz);
      if (d >= d3) continue;
      if (d < d0) {
        d3 = d2;
        d2 = d1;
        d1 = d0;
        d0 = d;
      } else if (d < d1) {
        d3 = d2;
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d3 = d2;
        d2 = d;
      } else d3 = d;
    }
    const most = (Math.sqrt(d3) + 2 * ROUND + 1e-6) ** 2;
    some = 0;
    for (let i = 0; i < LEDS; i++) if (far[i] <= most) around[some++] = i;
  }
  function nearest(p) {
    if (here.distanceToSquared(p) > ROUND * ROUND) lookAround(p);
    for (const one of best) {
      one[0] = 1e9;
      one[1] = 0;
    }
    for (let k = 0; k < some; k++) {
      const i = around[k];
      const dx = ledPos[i * 3] - p.x;
      const dy = ledPos[i * 3 + 1] - p.y;
      const dz = ledPos[i * 3 + 2] - p.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= best[3][0]) continue;
      const last = best[3];
      last[0] = d2;
      last[1] = i;
      for (let j = 3; j > 0 && best[j][0] < best[j - 1][0]; j--) {
        const other = best[j];
        best[j] = best[j - 1];
        best[j - 1] = other;
      }
    }
    return best;
  }
  function needle(p, d, len, col, shade, ao) {
    side.crossVectors(d, up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    // Wider than a real needle: fewer of them have to cover as much.
    wide.crossVectors(d, side).normalize().cross(d).normalize().multiplyScalar(thick);
    a.copy(p).sub(wide);
    b.copy(p).add(wide);
    c.copy(d).multiplyScalar(len).add(p);
    n.crossVectors(d, wide).normalize();
    // The front face looks up: from below the silvery underside shows.
    if (n.y < 0) n.negate();
    const flipped = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(n) < 0;
    const [one, two] = flipped ? [b, a] : [a, b];
    const row = needles.next();
    const to = needles.rows;
    to[row] = one.x;
    to[row + 1] = one.y;
    to[row + 2] = one.z;
    to[row + 3] = two.x;
    to[row + 4] = two.y;
    to[row + 5] = two.z;
    to[row + 6] = c.x;
    to[row + 7] = c.y;
    to[row + 8] = c.z;
    to[row + 9] = n.x;
    to[row + 10] = n.y;
    to[row + 11] = n.z;
    to[row + 12] = col[0] * shade;
    to[row + 13] = col[1] * shade;
    to[row + 14] = col[2] * shade;
    to[row + 15] = ao;
    nearest(c.copy(p).addScaledVector(d, len / 2));
    for (let k = 0; k < 4; k++) {
      const near2 = best[k][0] * size * size;
      to[row + 16 + k] = best[k][1];
      to[row + 20 + k] = 1 / (near2 + 0.0005) - 1 / (near2 + 0.05);
    }
  }
  const aoAt = p =>
    Math.min(1, Math.max(0.12, (Math.hypot(p.x - CENTER.x, p.z - CENTER.z) / Math.max(radiusAt(p.y), 0.05)) ** 1.5));

  const GREEN = tree.greens;
  // A twig: a slightly sagging line with needles in two flat rows and a
  // sparser row on top, all pointing a little towards the tip.
  function twig(start, t0, len, sag, col, shade, depth = 0) {
    const p = start.clone();
    const t = t0.clone().normalize();
    const step = 0.0065 * apart;
    let nextSub = 0.025 + 0.015 * random();
    let flip = random() < 0.5 ? 1 : -1;
    for (let s = 0; s < len; s += step) {
      // Longer twigs fork again, in the same flat spray.
      if (depth < 1 && len > 0.11 && s > nextSub && s < len - 0.04) {
        side.crossVectors(t, up);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        const sub = t
          .clone()
          .multiplyScalar(0.6)
          .addScaledVector(side, flip * 0.8);
        sub.y += U(-0.15, 0.2);
        sub.normalize();
        twig(p, sub, 0.45 * (len - s) + 0.04, sag, col, shade, depth + 1); // copies p, leaves it be
        flip = -flip;
        nextSub += 0.04 * U(0.8, 1.3);
      }
      side.crossVectors(t, up);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      lift.crossVectors(side, t).normalize();
      const ao = aoAt(p);
      // Two flat rows on the sides and a shorter row lying forward on top, so
      // the twig looks full.
      const nl = (tree.needle + 0.01 * random()) * long;
      const shorter = 0.55 + 0.45 * Math.min(1, (len - s) / 0.06);
      // needle() turns `side` along with each needle, so the rows are not even: that is the look.
      if (tree.brush)
        for (let k = 0, turn = U(0, 2 * Math.PI); k < 4; k++, turn += Math.PI / 2) {
          dir
            .copy(t)
            .multiplyScalar(0.75)
            .addScaledVector(side.crossVectors(t, up).normalize(), Math.cos(turn))
            .addScaledVector(lift, 0.8 * Math.sin(turn) + 0.15);
          dir.x += U(-0.15, 0.15);
          dir.y += U(-0.15, 0.15);
          dir.z += U(-0.15, 0.15);
          dir.normalize();
          needle(p, dir, nl * shorter, col, shade * U(0.8, 1.2), ao);
        }
      else
        for (const k of [-1, 1, -0.5, 0.5, 0]) {
          if (Math.abs(k) === 0.5 && random() < 0.7) continue;
          if (k === 0 && random() < 0.4) continue;
          const fwd = FORWARD[Math.abs(k)];
          dir
            .copy(t)
            .multiplyScalar(fwd)
            .addScaledVector(side, Math.sign(k) * 0.85)
            .addScaledVector(lift, k === 0 ? 0.55 : U(-0.05, 0.3));
          dir.x += U(-0.15, 0.15);
          dir.y += U(-0.15, 0.15);
          dir.z += U(-0.15, 0.15);
          dir.normalize();
          needle(p, dir, nl * shorter * (k === 0 ? 0.75 : 1), col, shade * U(0.8, 1.2), ao);
        }
      p.addScaledVector(t, step);
      t.y -= sag * step;
      t.normalize();
    }
    return p;
  }
  function stem(pts, w0, w1) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const g = new THREE.CylinderGeometry(
        w1 + (w0 - w1) * (1 - (i + 1) / pts.length),
        w1 + (w0 - w1) * (1 - i / pts.length),
        1,
        4,
        1,
        true,
      ).toNonIndexed();
      const from = pts[i];
      const to = pts[i + 1];
      const mid = from.clone().add(to).multiplyScalar(0.5);
      const d = to.clone().sub(from);
      g.applyMatrix4(
        new THREE.Matrix4().compose(
          mid,
          new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()),
          new V(1, d.length(), 1),
        ),
      );
      wood.push(tinted(g, tree.coat ? [0.03, 0.05, 0.016] : [0.035, 0.025, 0.018]));
    }
  }
  // A branch from the trunk: rises a little, sags towards the tip, and
  // carries side twigs that get shorter towards its end.
  function branch(y, ang, reach, small) {
    const lowness = 1 - (y - 0.25) / (TOP - 0.25);
    const rise = tree.rise(lowness) + U(-0.1, 0.1);
    const sag = tree.sag(lowness);
    const col = GREEN[Math.floor(random() * GREEN.length)];
    const shade = U(0.75, 1.25);
    const out = new V(Math.cos(ang), 0, Math.sin(ang));
    const t = out.clone().multiplyScalar(Math.cos(rise)).setY(Math.sin(rise));
    const p = new V(CENTER.x, y, CENTER.z).addScaledVector(out, 0.03);
    const pts = [p.clone()];
    const L = reach;
    const step = 0.0075;
    const every = (small ? 0.045 : tree.every) * apart;
    let s = 0;
    let nextTwig = U(0.06, 0.12);
    let flip = random() < 0.5 ? 1 : -1;
    let wander = U(-0.4, 0.4);
    while (s < L) {
      const sideDir = new V().crossVectors(t, up).normalize();
      if (s > nextTwig && s < L - 0.03) {
        const left = 1 - s / L;
        const tl = (small ? 0.24 : tree.twigs) * L * left ** 0.6 + 0.07;
        const td = t
          .clone()
          .multiplyScalar(0.6)
          .addScaledVector(sideDir, flip * 0.8)
          .normalize();
        td.y += U(-0.18, 0.22);
        td.normalize();
        twig(p, td, tl, U(0.1, 0.7), col, shade);
        flip = -flip;
        nextTwig += every * U(0.7, 1.3);
      }
      // Needles straight on the branch too, outside the bare start.
      if (tree.coat ? s > 0.03 && Math.round(s / step) % Math.round(apart) === 0 : s > 0.08) {
        const ao = aoAt(p);
        if (tree.coat)
          for (let k = 0, turn = U(0, 2 * Math.PI); k < 4; k++, turn += Math.PI / 2) {
            dir
              .copy(t)
              .multiplyScalar(0.8)
              .addScaledVector(sideDir, Math.cos(turn))
              .addScaledVector(up, Math.sin(turn));
            dir.y += U(-0.1, 0.1);
            dir.normalize();
            needle(p, dir, tree.needle * U(0.8, 1.1), col, shade, ao);
          }
        else
          for (const k of [-1, 1]) {
            dir
              .copy(t)
              .multiplyScalar(0.5)
              .addScaledVector(sideDir, k * 0.85)
              .normalize();
            dir.y += U(-0.1, 0.25);
            dir.normalize();
            needle(p, dir, tree.needle, col, shade, ao);
          }
      }
      p.addScaledVector(t, step);
      s += step;
      t.addScaledVector(sideDir, wander * step);
      wander += U(-0.6, 0.6) * step * 10;
      wander *= 0.98;
      // Sag, then the tip turns up a little at the very end.
      t.y -= sag * step * (s / L < 0.7 ? 1 : -2.2);
      t.normalize();
      if (Math.round(s / step) % 8 === 0) pts.push(p.clone());
    }
    pts.push(p.clone());
    if (!small) stem(pts, (tree.coat ? 0.005 : 0.008) * (0.5 + 0.5 * lowness), tree.coat ? 0.001 : 0.002);
    twig(p, t, 0.08, -0.5, col, shade * 1.2); // the leading twig at the tip, a lighter young shoot
    return p;
  }
  /** What has grown since the last call. */
  function piece() {
    const out = { needles: needles.count ? packed(needles) : null, solid: wood.length ? merged(wood) : null };
    needles.count = 0;
    wood = [];
    if (size !== 1)
      for (const { position } of [out.needles, out.solid].filter(Boolean))
        for (let i = 0; i < position.length; i++)
          position[i] = i % 3 === 1 ? position[i] * size : CENTER.x + (position[i] - CENTER.x) * size;
    return out;
  }

  // Trunk, stand and the ornament on the top come first.
  const trunk = new THREE.CylinderGeometry(0.015, 0.04, TOP, 8).toNonIndexed();
  trunk.translate(CENTER.x, TOP / 2, CENTER.z);
  const stand = new THREE.CylinderGeometry(0.16, 0.18, 0.14, 16).toNonIndexed();
  stand.translate(CENTER.x, 0.07, CENTER.z);
  const tip = new THREE.ConeGeometry(0.025, 0.2, 10).toNonIndexed();
  tip.translate(CENTER.x, TOP + 0.13, CENTER.z);
  const knob = new THREE.SphereGeometry(0.035, 12, 8).toNonIndexed();
  knob.translate(CENTER.x, TOP + 0.02, CENTER.z);
  wood.push(
    tinted(trunk, [0.06, 0.04, 0.028]),
    tinted(stand, [0.06, 0.05, 0.045]),
    tinted(tip, [0.5, 0.04, 0.05]),
    tinted(knob, [0.5, 0.04, 0.05]),
  );
  yield piece();

  /** How far the LEDs beside a low whorl are from the trunk: its branches carry them. */
  function skirt(y) {
    if (!tree.skirt || y >= 0.5) return 0;
    let widest = 0;
    for (let i = 0; i < LEDS; i++) {
      if (Math.abs(ledPos[i * 3 + 1] - y - 0.05) >= 0.12) continue;
      widest = Math.max(widest, Math.hypot(ledPos[i * 3] - CENTER.x, ledPos[i * 3 + 2] - CENTER.z));
    }
    return 0.96 * widest;
  }
  const tips = [];
  for (let y = tree.from; y < TOP - 0.05; y += tree.tiers + U(-0.01, 0.01)) {
    const R = Math.max(radiusAt(y), skirt(y));
    const count = Math.max(4, Math.round(4 + R * tree.crowd));
    const turn = U(0, Math.PI * 2);
    for (let j = 0; j < count; j++) {
      const ang = turn + ((j + U(-0.3, 0.3)) / count) * Math.PI * 2;
      const spread = 1 - 0.12 * Math.max(0, 1 - (y - 0.3) / 0.5); // the lowest a little shorter, so their LEDs show
      const end = branch(y + U(-0.015, 0.015), ang, R * spread * U(0.82, 1.12) + 0.03, false);
      if (y >= 0.3) tips.push(end); // a bauble needs room below
    }
    // Smaller branches between the whorls fill the gaps: many below, none in
    // the top third, where the tiers show as on a real fir.
    const between = y > tree.until * TOP ? 0 : Math.round(count * tree.filled);
    const yb = y + tree.tiers / 2 - 0.0005;
    if (yb < TOP - 0.1)
      for (let j = 0; j < between; j++) branch(yb, U(0, Math.PI * 2), radiusAt(yb) * U(0.5, 0.8), true);
    yield piece();
  }
  // The leader at the top, and baubles hanging from branch tips.
  twig(new V(CENTER.x, TOP - 0.1, CENTER.z), up.clone(), 0.2, 0, GREEN[0], 1.1);
  for (let k = 0; baubles && k < 18; k++) {
    const p = tips[Math.floor(random() * tips.length)];
    const back = 0.88;
    const ball = new THREE.SphereGeometry(0.03, 14, 10).toNonIndexed();
    ball.translate(CENTER.x + (p.x - CENTER.x) * back, p.y - 0.05, CENTER.z + (p.z - CENTER.z) * back);
    wood.push(tinted(ball, k % 3 ? [0.45, 0.025, 0.035] : [0.5, 0.36, 0.14]));
  }
  yield piece();
}

/** The needles as arrays for the graphics card, three corners each. Every
 * second needle comes in the first half, so a slow phone can draw only that
 * half and still has the whole tree. Small numbers go as bytes; the
 * dark greens are stored five times as bright, to use their whole range. */
export const TINT_SCALE = 5;
function packed({ rows, count: m }) {
  const half = Math.ceil(m / 2);
  const out = {
    position: new Float32Array(m * 9),
    normal: new Int8Array(m * 12),
    tint: new Uint8Array(m * 12),
    near: new Uint16Array(m * 12),
    nearW: new Float32Array(m * 12),
  };
  for (let j = 0; j < m; j++) {
    const at = j % 2 ? half + (j - 1) / 2 : j / 2;
    const row = j * ROW;
    for (let q = 0; q < 9; q++) out.position[at * 9 + q] = rows[row + q];
    for (let k = 0; k < 3; k++) {
      const o = (at * 3 + k) * 4;
      const light = k === 2 ? 1.35 : 1; // the tip is a little lighter
      for (let q = 0; q < 3; q++) {
        out.normal[o + q] = Math.round(rows[row + 9 + q] * 127);
        out.tint[o + q] = Math.min(255, Math.round(rows[row + 12 + q] * light * TINT_SCALE * 255));
      }
      out.tint[o + 3] = Math.round(rows[row + 15] * 255);
      for (let q = 0; q < 4; q++) {
        out.near[o + q] = rows[row + 16 + q];
        out.nearW[o + q] = rows[row + 20 + q];
      }
    }
  }
  return out;
}
/** The needles that have grown, a row of numbers for each: three corners, the
 * normal, the colour, how open it stands, its four LEDs and their weights. An object
 * for each took several times as long. */
const ROW = 24;
function openRows() {
  return {
    rows: new Float64Array(ROW * 4096),
    count: 0,
    /** Where the next one goes. */
    next() {
      if (ROW * (this.count + 1) > this.rows.length) {
        const more = new Float64Array(2 * this.rows.length);
        more.set(this.rows);
        this.rows = more;
      }
      return ROW * this.count++;
    },
  };
}
