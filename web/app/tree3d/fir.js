/* The fir, drawn branch by branch like a real one: whorls of branches around
 * the trunk, rising a little and sagging at the tip; each a flat spray of side
 * twigs, every twig covered in needles.
 *
 * It takes a while (some 180 000 needles), so it runs in a worker of its own
 * (fir-worker.js) and hands the tree over in pieces, from the bottom up. No
 * page and no graphics card is needed here, only numbers.
 */
import * as THREE from '../../vendor/three/three.module.min.js';

/** Where the trunk stands: in the corner of the room, in metres. */
export const CENTER = { x: 0.95, z: 0.95 };
const FLOOR = 0.3;            // the lowest LED's height
const HEIGHT = 1.48;          // from the lowest LED to the highest
const REACH = 0.88;           // no LED further from the trunk: there is a wall

/** Random numbers that are the same every time, so the fir is too (mulberry32). */
function seeded(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places the LEDs in the room, and finds the fir that fits them: just wide
 * enough around the LEDs, which sit in the branches, not at the tips.
 * `strings` as useTree makes them: [height, angle, x, y, z] for each LED. */
export function fit(strings) {
  const all = strings.flat();
  const highest = Math.max(1e-6, ...all.map(L => L[4])), widest = Math.max(1e-6, ...all.map(L => Math.hypot(L[2], L[3])));
  const k = Math.min(HEIGHT / highest, REACH / widest), top = highest * k + 0.42;
  const need = all.map(([, , x, y, z]) => Math.hypot(x, y) * k / Math.max(0.15, 1 - (FLOOR + z * k - 0.22) / (top - 0.18))).sort((a, b) => a - b);
  const radius = Math.min(1, Math.max(0.3, 1.08 * need[Math.floor(need.length * 0.9)]));
  // The layout is x, y on the floor and z up; in the drawing y is up. Putting
  // the layout's y along the drawing's x (and x along z) keeps the turns of
  // the string going the same way as on the real tree, not mirrored.
  const leds = strings.map(s => s.map(([, , x, y, z]) => new THREE.Vector3(CENTER.x + y * k, FLOOR + z * k, CENTER.z + x * k)));
  return { shape: { top, radius, center: CENTER }, leds };
}

export function tinted(geometry, colour) {
  const n = geometry.attributes.position.count, a = new Float32Array(n * 3);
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
    for (const g of parts) { out[name].set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
  }
  return out;
}

/** Grows the fir and yields its pieces: { needles, solid }, either may be
 * missing. `ledPos` holds every LED's x, y, z in a row. */
export function* growFir({ top: TOP, radius: R0 }, ledPos) {
  const random = seeded(415870660), U = (a, b) => a + (b - a) * random();
  const LEDS = ledPos.length / 3;
  const radiusAt = y => Math.max(0.03, R0 * (1 - (y - 0.22) / (TOP - 0.18)));
  const V = THREE.Vector3, up = new V(0, 1, 0);
  const a = new V(), b = new V(), c = new V(), side = new V(), lift = new V(), dir = new V(), wide = new V(), n = new V(), ab = new V(), ac = new V();
  let needles = [], wood = [];

  // The four nearest LEDs and how strongly each lights this spot: sharp up
  // close, minus the soft part the clusters already give.
  const best = [[0, 0], [0, 0], [0, 0], [0, 0]];
  function nearest(p) {
    for (const one of best) { one[0] = 1e9; one[1] = 0; }
    for (let i = 0; i < LEDS; i++) {
      const dx = ledPos[i * 3] - p.x, dy = ledPos[i * 3 + 1] - p.y, dz = ledPos[i * 3 + 2] - p.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= best[3][0]) continue;
      const last = best[3]; last[0] = d2; last[1] = i;
      for (let k = 3; k > 0 && best[k][0] < best[k - 1][0]; k--) [best[k], best[k - 1]] = [best[k - 1], best[k]];
    }
    return best;
  }
  function needle(p, d, len, col, shade, ao) {
    side.crossVectors(d, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    // Wider than a real needle: fewer of them have to cover as much.
    wide.crossVectors(d, side).normalize().cross(d).normalize().multiplyScalar(0.0024);
    a.copy(p).sub(wide); b.copy(p).add(wide); c.copy(d).multiplyScalar(len).add(p);
    n.crossVectors(d, wide).normalize();
    // The front face looks up: from below the silvery underside shows.
    if (n.y < 0) n.negate();
    const flipped = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(n) < 0;
    const [one, two] = flipped ? [b, a] : [a, b];
    const corners = [one.x, one.y, one.z, two.x, two.y, two.z, c.x, c.y, c.z], normal = [n.x, n.y, n.z];
    nearest(c.copy(p).addScaledVector(d, len / 2));
    needles.push({ corners, normal, colour: col.map(v => v * shade), ao,
      near: best.map(x => x[1]), nearW: best.map(([d2]) => 1 / (d2 + 0.0005) - 1 / (d2 + 0.05)) });
  }
  const aoAt = p => Math.min(1, Math.max(0.12, (Math.hypot(p.x - CENTER.x, p.z - CENTER.z) / Math.max(radiusAt(p.y), 0.05)) ** 1.5));

  const GREEN = [[0.018, 0.062, 0.03], [0.022, 0.07, 0.033], [0.019, 0.058, 0.04]];
  // A twig: a slightly sagging line with needles in two flat rows and a
  // sparser row on top, all pointing a little towards the tip.
  function twig(start, t0, len, sag, col, shade, depth = 0) {
    const p = start.clone(), t = t0.clone().normalize(), step = 0.0065;
    let nextSub = 0.025 + 0.015 * random(), flip = random() < 0.5 ? 1 : -1;
    for (let s = 0; s < len; s += step) {
      // Longer twigs fork again, in the same flat spray.
      if (depth < 1 && len > 0.11 && s > nextSub && s < len - 0.04) {
        side.crossVectors(t, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
        const sub = t.clone().multiplyScalar(0.6).addScaledVector(side, flip * 0.8); sub.y += U(-0.15, 0.2); sub.normalize();
        twig(p, sub, 0.45 * (len - s) + 0.04, sag, col, shade, depth + 1);   // copies p, leaves it be
        flip = -flip; nextSub += 0.04 * U(0.8, 1.3);
      }
      side.crossVectors(t, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
      lift.crossVectors(side, t).normalize();
      const ao = aoAt(p);
      // Long needles (Nordmann: 2-3.5 cm), two flat rows on the sides and
      // a shorter row lying forward on top, so the twig looks full.
      const nl = 0.026 + 0.01 * random(), shorter = 0.55 + 0.45 * Math.min(1, (len - s) / 0.06);
      // needle() turns `side` along with each needle, so the rows are not even: that is the look.
      for (const k of [-1, 1, -0.5, 0.5, 0]) {
        if (Math.abs(k) === 0.5 && random() < 0.7) continue;
        if (k === 0 && random() < 0.4) continue;
        const fwd = k === 0 ? 1.1 : Math.abs(k) === 1 ? 0.45 : 0.9;
        dir.copy(t).multiplyScalar(fwd).addScaledVector(side, Math.sign(k) * 0.85).addScaledVector(lift, k === 0 ? 0.55 : U(-0.05, 0.3));
        dir.x += U(-0.15, 0.15); dir.y += U(-0.15, 0.15); dir.z += U(-0.15, 0.15); dir.normalize();
        needle(p, dir, nl * shorter * (k === 0 ? 0.75 : 1), col, shade * U(0.8, 1.2), ao);
      }
      p.addScaledVector(t, step);
      t.y -= sag * step; t.normalize();
    }
    return p;
  }
  function stem(pts, w0, w1) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const g = new THREE.CylinderGeometry(w1 + (w0 - w1) * (1 - (i + 1) / pts.length), w1 + (w0 - w1) * (1 - i / pts.length), 1, 4, 1, true).toNonIndexed();
      const from = pts[i], to = pts[i + 1], mid = from.clone().add(to).multiplyScalar(0.5), d = to.clone().sub(from);
      g.applyMatrix4(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), new V(1, d.length(), 1)));
      wood.push(tinted(g, [0.035, 0.025, 0.018]));
    }
  }
  // A branch from the trunk: rises a little, sags towards the tip, and
  // carries side twigs that get shorter towards its end.
  function branch(y, ang, reach, small) {
    const lowness = 1 - (y - 0.25) / (TOP - 0.25);
    // A Nordmann fir: branches stand out flat, the upper ones point up, and
    // every tip curves up a little. Nothing hangs.
    const rise = 0.08 + 0.45 * (1 - lowness) ** 1.5 + U(-0.1, 0.1), sag = 0.25 + 0.35 * lowness;
    const col = GREEN[Math.floor(random() * GREEN.length)], shade = U(0.75, 1.25);
    const out = new V(Math.cos(ang), 0, Math.sin(ang));
    const t = out.clone().multiplyScalar(Math.cos(rise)).setY(Math.sin(rise));
    const p = new V(CENTER.x, y, CENTER.z).addScaledVector(out, 0.03), pts = [p.clone()];
    const L = reach, step = 0.0075, every = small ? 0.045 : 0.034;
    let s = 0, nextTwig = U(0.06, 0.12), flip = random() < 0.5 ? 1 : -1, wander = U(-0.4, 0.4);
    while (s < L) {
      const sideDir = new V().crossVectors(t, up).normalize();
      if (s > nextTwig && s < L - 0.03) {
        const left = 1 - s / L, tl = (small ? 0.24 : 0.4) * L * left ** 0.6 + 0.07;
        const td = t.clone().multiplyScalar(0.6).addScaledVector(sideDir, flip * 0.8).normalize();
        td.y += U(-0.18, 0.22); td.normalize(); twig(p, td, tl, U(0.1, 0.7), col, shade);
        flip = -flip; nextTwig += every * U(0.7, 1.3);
      }
      // Needles straight on the branch too, outside the bare start.
      if (s > 0.08) {
        const ao = aoAt(p);
        for (const k of [-1, 1]) {
          dir.copy(t).multiplyScalar(0.5).addScaledVector(sideDir, k * 0.85).normalize(); dir.y += U(-0.1, 0.25); dir.normalize();
          needle(p, dir, 0.026, col, shade, ao);
        }
      }
      p.addScaledVector(t, step); s += step;
      t.addScaledVector(sideDir, wander * step); wander += U(-0.6, 0.6) * step * 10; wander *= 0.98;
      // Sag, then the tip turns up a little at the very end.
      t.y -= sag * step * (s / L < 0.7 ? 1 : -2.2); t.normalize();
      if (Math.round(s / step) % 8 === 0) pts.push(p.clone());
    }
    pts.push(p.clone());
    if (!small) stem(pts, 0.008 * (0.5 + 0.5 * lowness), 0.002);
    twig(p, t, 0.08, -0.5, col, shade * 1.2);         // the leading twig at the tip, a lighter young shoot
    return p;
  }
  /** What has grown since the last call. */
  function piece() {
    const out = { needles: needles.length ? packed(needles) : null, solid: wood.length ? merged(wood) : null };
    needles = []; wood = [];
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
  wood.push(tinted(trunk, [0.06, 0.04, 0.028]), tinted(stand, [0.06, 0.05, 0.045]), tinted(tip, [0.5, 0.04, 0.05]), tinted(knob, [0.5, 0.04, 0.05]));
  yield piece();

  const tips = [];
  for (let y = 0.3; y < TOP - 0.05; y += 0.085 + U(-0.01, 0.01)) {
    const R = radiusAt(y), count = Math.max(4, Math.round(4 + R * 8)), turn = U(0, Math.PI * 2);
    for (let j = 0; j < count; j++) {
      const ang = turn + (j + U(-0.3, 0.3)) / count * Math.PI * 2;
      const spread = 1 - 0.12 * Math.max(0, 1 - (y - 0.3) / 0.5);   // the lowest a little shorter, so their LEDs show
      tips.push(branch(y + U(-0.015, 0.015), ang, R * spread * U(0.82, 1.12) + 0.03, false));
    }
    // Smaller branches between the whorls fill the gaps: many below, none in
    // the top third, where the tiers show as on a real fir.
    const between = y > 0.66 * TOP ? 0 : Math.round(count * 0.8), yb = y + 0.042;
    if (yb < TOP - 0.1) for (let j = 0; j < between; j++) branch(yb, U(0, Math.PI * 2), radiusAt(yb) * U(0.5, 0.8), true);
    yield piece();
  }
  // The leader at the top, and baubles hanging from branch tips.
  twig(new V(CENTER.x, TOP - 0.1, CENTER.z), up.clone(), 0.2, 0, GREEN[0], 1.1);
  for (let k = 0; k < 18; k++) {
    const p = tips[Math.floor(random() * tips.length)], back = 0.88;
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
function packed(list) {
  const m = list.length, half = Math.ceil(m / 2);
  const out = { position: new Float32Array(m * 9), normal: new Int8Array(m * 12), tint: new Uint8Array(m * 12), near: new Uint16Array(m * 12), nearW: new Float32Array(m * 12) };
  list.forEach((one, j) => {
    const at = j % 2 ? half + (j - 1) / 2 : j / 2;
    out.position.set(one.corners, at * 9);
    for (let k = 0; k < 3; k++) {
      const o = (at * 3 + k) * 4, light = k === 2 ? 1.35 : 1;       // the tip is a little lighter
      for (let q = 0; q < 3; q++) {
        out.normal[o + q] = Math.round(one.normal[q] * 127);
        out.tint[o + q] = Math.min(255, Math.round(one.colour[q] * light * TINT_SCALE * 255));
      }
      out.tint[o + 3] = Math.round(one.ao * 255);
      out.near.set(one.near, o);
      out.nearW.set(one.nearW, o);
    }
  });
  return out;
}
