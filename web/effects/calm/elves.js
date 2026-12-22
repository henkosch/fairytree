import { clamp, smooth, lerp3, turnBy } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { allLeds, geo, bulbId, radiusAt, onSurface, onNewTree } from '../lib/tree.js';
import { glow, settle, tintTo } from '../lib/light.js';

// Elves in the branches: pairs of eyes open in the dark, blink, and a
// spark scurries off to peep out somewhere else.
const ELVES = { elves: 13, stay_s: 6.5, run_s: 1.8, moss: [44, 14, 0], fir: [0, 24, 7], spark: [255, 150, 45], seed: 1044 };
const EYES = [[255, 150, 20], [90, 255, 50], [255, 95, 10], [120, 200, 255]];
// Two LEDs side by side, seen from outside, make a pair of eyes. Where there
// are too few such pairs, looser ones will do.
let faces = null;
onNewTree(() => { faces = null; });
function findFaces() {
  const out = allLeds.map(L => Math.hypot(L.x, L.y)), round = allLeds.map(L => radiusAt(L.z)), outside = [];
  allLeds.forEach((L, i) => { if (out[i] > 0.75 * round[i]) outside.push(i); });
  for (let loose = 1; loose < 20; loose *= 1.4) {
    const found = [];
    for (const i of outside) for (let j = i + 1; j < allLeds.length; j++) {
      const A = allLeds[i], B = allLeds[j];
      if (Math.abs(A.z - B.z) > 0.6 * loose || Math.abs(out[i] - out[j]) >= 1.3 * loose) continue;
      const across = Math.abs(turnBy(A.angle, B.angle)) * round[i];
      if (across > 1.1 && across < 2.4 * loose) found.push([i, j]);
    }
    if (found.length >= 12) return found;
  }
  return [];
}
function elves(t, p) {
  const G = geo(p), mine = bulbId(p, 0);
  const out = G.map((L, i) => {
    const id = mine + i, n = 0.25 + 0.75 * noise(p.seed + id, 0.9 * t);
    return lerp3(p.fir, p.moss, h01(id * 3 + p.seed)).map(v => v * n);
  });
  faces ??= findFaces();
  if (!faces.length) return settle(out);
  const elves = Math.min(p.elves, Math.ceil(allLeds.length / 15));
  for (let e = 0; e < elves; e++) {
    const cycle = p.stay_s + p.run_s + 2 * h01(p.seed + e), s = t + cycle * h01(p.seed * 3 + e), gen = Math.floor(s / cycle), age = s - gen * cycle;
    const face = g => faces[Math.floor(h01(p.seed * 97 + e * 1009 + g) * faces.length)], here = face(gen), r = Random(p.seed * 5 + e * 100 + gen);
    const stay = cycle - p.run_s, tint = EYES[Math.floor(4 * h01(p.seed + 13 * e))];
    if (age < stay) {
      let open = smooth(clamp(age / 0.35, 0, 1)) * (1 - smooth(clamp((age - stay + 0.3) / 0.3, 0, 1)));
      const b1 = r.uniform(1, 2.2), b2 = b1 + (r.random() < 0.5 ? 0.45 : r.uniform(1.2, 2.2));
      for (const b of [b1, b2]) open *= 1 - 0.97 * smooth(clamp(1 - Math.abs(age - b) / 0.17, 0, 1));
      for (const id of here) { const i = id - mine; if (i >= 0 && i < G.length) tintTo(out[i], tint, open); }
    }
    // Off to the next hiding place, a little hop at a time.
    const A = allLeds[here[0]], B = allLeds[face(gen + 1)[0]], from = stay - 0.1;
    for (let g = 0; g <= 36; g++) {
      const born = g / 36 * p.run_s, u = smooth(born / p.run_s), late = age - from - born;
      for (const past of [late, late + cycle]) if (past > 0 && past < 1.2) {
        const [X, Y] = past === late ? [A, B] : [allLeds[face(gen - 1)[0]], allLeds[here[0]]];
        const z = X.z + (Y.z - X.z) * u + 0.7 * Math.abs(Math.sin(3 * Math.PI * u));
        glow(out, G, onSurface(X.angle + turnBy(Y.angle, X.angle) * u, z), 0.7, p.spark, 0.4 * smooth(Math.min(1, past / 0.08)) * Math.exp(-past / 0.22));
      }
    }
  }
  return settle(out);
}

export default {
  id: 'elves',
  mood: 'calm',
  defaults: ELVES,
  colors: elves,
};
