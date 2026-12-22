import { N, clamp, smooth, lerp3, turnBy } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { geo, onSecond, radiusAt, onSurface, bothTrees } from '../lib/tree.js';
import { glow, settle, tintTo } from '../lib/light.js';

// Elves in the branches: pairs of eyes open in the dark, blink, and a
// spark scurries off to peep out somewhere else.
const ELVES = { elves: 13, stay_s: 6.5, run_s: 1.8, moss: [44, 14, 0], fir: [0, 24, 7], spark: [255, 150, 45], seed: 1044 };
const EYES = [[255, 150, 20], [90, 255, 50], [255, 95, 10], [120, 200, 255]];
// Two LEDs side by side, seen from outside, make a pair of eyes.
const FACES = [];
bothTrees.forEach((A, i) => bothTrees.forEach((B, j) => {
  if (j <= i || Math.abs(A[4] - B[4]) > 0.6) return;
  const across = Math.abs(turnBy(A[1], B[1])) * radiusAt(A[4]), deep = Math.abs(Math.hypot(A[2], A[3]) - Math.hypot(B[2], B[3]));
  if (across > 1.1 && across < 2.4 && deep < 1.3 && Math.hypot(A[2], A[3]) > 0.75 * radiusAt(A[4])) FACES.push([i, j]);
}));
function elves(t, p) {
  const G = geo(p), mine = p.string === 2 ? N : 0;
  const out = G.map((L, i) => {
    const id = mine + i, n = 0.25 + 0.75 * noise(p.seed + id, 0.9 * t);
    return lerp3(p.fir, p.moss, h01(id * 3 + p.seed)).map(v => v * n);
  });
  if (!FACES.length) return settle(out);
  for (let e = 0; e < p.elves; e++) {
    const cycle = p.stay_s + p.run_s + 2 * h01(p.seed + e), s = t + cycle * h01(p.seed * 3 + e), gen = Math.floor(s / cycle), age = s - gen * cycle;
    const face = g => FACES[Math.floor(h01(p.seed * 97 + e * 1009 + g) * FACES.length)], here = face(gen), r = Random(p.seed * 5 + e * 100 + gen);
    const stay = cycle - p.run_s, tint = EYES[Math.floor(4 * h01(p.seed + 13 * e))];
    if (age < stay) {
      let open = smooth(clamp(age / 0.35, 0, 1)) * (1 - smooth(clamp((age - stay + 0.3) / 0.3, 0, 1)));
      const b1 = r.uniform(1, 2.2), b2 = b1 + (r.random() < 0.5 ? 0.45 : r.uniform(1.2, 2.2));
      for (const b of [b1, b2]) open *= 1 - 0.97 * smooth(clamp(1 - Math.abs(age - b) / 0.17, 0, 1));
      for (const id of here) { const i = id - mine; if (i >= 0 && i < N) tintTo(out[i], tint, open); }
    }
    // Off to the next hiding place, a little hop at a time.
    const A = bothTrees[here[0]], B = bothTrees[face(gen + 1)[0]], from = stay - 0.1;
    for (let g = 0; g <= 36; g++) {
      const born = g / 36 * p.run_s, u = smooth(born / p.run_s), late = age - from - born;
      for (const past of [late, late + cycle]) if (past > 0 && past < 1.2) {
        const [X, Y] = past === late ? [A, B] : [bothTrees[face(gen - 1)[0]], bothTrees[here[0]]];
        const z = X[4] + (Y[4] - X[4]) * u + 0.7 * Math.abs(Math.sin(3 * Math.PI * u));
        glow(out, G, onSurface(X[1] + turnBy(Y[1], X[1]) * u, z), 0.7, p.spark, 0.4 * smooth(Math.min(1, past / 0.08)) * Math.exp(-past / 0.22));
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
  second: onSecond,
};
