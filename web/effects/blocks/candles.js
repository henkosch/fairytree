import { clamp, dist2, dist3 } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { allLeds, onNewTree } from '../lib/tree.js';
import { happenings } from '../lib/time.js';
import { amount, colors, number, size } from './settings.js';
import { pick, rise } from './tools.js';

// Candles on the branches: each breathes, wavers and sputters, lights the
// needles around it, burns down, and another is lit elsewhere. A draught bows
// the flames it passes and nearly blows them out.
const places = new Map();                      // seed and number -> LEDs evenly all over the tree
onNewTree(() => places.clear());
function spread(seed, count) {
  const key = seed + ':' + count;
  if (places.has(key)) return places.get(key);
  const r = Random(seed * 1013), away = allLeds.map(() => Infinity), list = [];
  let next = r.randrange(allLeds.length);
  while (list.length < count) {
    const last = allLeds[next];
    list.push(last);
    let most = -1;
    allLeds.forEach((L, i) => {
      away[i] = Math.min(away[i], dist2(L, last));
      const v = away[i] * r.uniform(0.7, 1);
      if (v > most) { most = v; next = i; }
    });
  }
  if (places.size > 50) places.clear();
  places.set(key, list);
  return list;
}
export default {
  id: 'candles', blend: 'cover', strength: 1,
  settings: [colors('#ff6412', '#ff7814'), amount(), size(), number('draught', 0, 1, 0.05, 0.5)],
  paint(t, s, on) {
    // On a few LEDs fewer candles, or it would be all flames.
    const count = Math.max(1, Math.round(Math.min(10 + 40 * s.amount, allLeds.length / 7))), at = spread(s.seed, 2 * count);
    const draughts = s.draught ? happenings(t, 8, s.seed * 7, 9) : [];
    for (let k = 0; k < count; k++) {
      const life = 40 + 60 * h01(s.seed + 3 * k), turn = t / life + h01(s.seed + 5 * k + 1), burnt = Math.floor(turn), age = (turn - burnt) * life;
      // Each has two places: it burns down at one, then the other is lit.
      const L = at[k + (burnt % 2 ? count : 0)], own = s.seed * 1000 + 31 * k + burnt * 7, wave = (n, pace) => noise(own + n, pace * t);
      const sputter = rise(wave(210, 0.45), 0.72, 1) * wave(250, 7);
      let f = (0.88 + 0.45 * wave(0, 0.9) + 0.55 * wave(50, 2.8) + 0.26 * wave(90, 6) - 0.64 - 0.5 * sputter) * rise(age, 0, 1.5) * rise(life - age, 0.3, 5);
      for (const d of draughts) {
        const far = dist3(L, d.P), since = t - d.at - far / 5;
        f *= 1 - s.draught * d.size * Math.exp(-far / 22) * rise(since, 0, 0.4) * Math.exp(-Math.max(0, since) / 0.8) * (0.65 + 0.35 * wave(130, 7));
      }
      if (f <= 0.01) continue;
      // Tall it burns pale, low it glows deep: the weaker of its colours fade first.
      const wax = pick(s.colors, k), most = Math.max(...wax, 1), deepened = much => wax.map(v => v * (v / most) ** much);
      const sway = pace => 1.1 * (wave(300 + 10 * pace, pace) - 0.5), P = [L[2] + sway(1.7), L[3] + sway(1.5), L[4] + 0.5 * sway(1.3)];
      on.ball(P, 0.62 * s.size ** 0.5, deepened(1.5 * (1 - rise(f, 0.35, 1.05)) + 0.3 * h01(own)), 1.1 * f);
      on.ball(P, 1.8 * s.size ** 0.4, deepened(1.4), 0.2 * clamp(f, 0, 1.2) ** 2);
    }
  },
};
