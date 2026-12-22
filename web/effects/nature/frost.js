import { smooth, dist2 } from '../lib/math.js';
import { Random, h01 } from '../lib/random.js';
import { geo, onNewTree } from '../lib/tree.js';
import { settle } from '../lib/light.js';

// Frost creeps over the tree from a few seeds, sparkling as it freezes,
// then shatters in a wave and glitters away.
const FROST = { cycle_s: 23, grow_s: 13, hold_s: 5, seeds: 3, ice: [30, 90, 255], front: [200, 230, 255], night: [0, 0, 3], seed: 51 };
const frostCache = new Map();
onNewTree(() => frostCache.clear());
function frostPlan(G, p, cycle) {
  const key = [p.seed, p.seeds, p.grow_s, p.string, cycle].join();
  let plan = frostCache.get(key);
  if (plan) return plan;
  const r = Random(p.seed * 1000 + cycle);
  const seeds = Array.from({ length: p.seeds }, () => r.randrange(G.length));
  // Each LED freezes when the nearest seed's frost arrives; the uneven
  // pace gives the front its ragged, feathery edge.
  let at = G.map((L, i) => Math.min(...seeds.map(s => Math.sqrt(dist2(L, G[s])))) * (1 + 0.6 * h01(cycle * 7919 + i)));
  const last = Math.max(...at) || 1;
  at = at.map(v => v / last * p.grow_s);
  const origin = G[r.randrange(G.length)];
  const shatter = G.map(L => p.grow_s + p.hold_s + Math.sqrt(dist2(L, origin)) / 18);
  plan = { at, shatter };
  if (frostCache.size > 100) frostCache.clear();
  frostCache.set(key, plan);
  return plan;
}
function frost(t, p) {
  const G = geo(p), cycle = Math.floor(t / p.cycle_s), local = t - cycle * p.cycle_s;
  const { at, shatter } = frostPlan(G, p, cycle), slot = Math.floor(t * 10);
  return settle(G.map((_, i) => {
    const px = p.night.slice();
    const add = (tint, w) => { for (let c = 0; c < 3; c++) px[c] += tint[c] * w; };
    if (local < at[i]) {
      add(p.ice, 0.12 * Math.exp((local - at[i]) / 0.5));       // the cold arrives
      return px;
    }
    const age = local - at[i], broken = local - shatter[i];
    if (broken < 0) {
      add(p.front, Math.exp(-age / 0.35));                      // the freezing front
      add(p.ice, 0.32 * smooth(Math.min(1, age)));
      if (h01(slot * 977 + i + cycle * 31) > 0.97) add(p.front, 0.9);
    } else if (broken < 1.6) {
      add([255, 255, 255], 1.4 * Math.exp(-broken / 0.12));    // it cracks
      if (h01(slot * 613 + i + cycle * 17) > 0.8) add(p.front, 0.8 * (1 - broken / 1.6));
    }
    return px;
  }));
}

export default {
  id: 'frost',
  mood: 'party',
  defaults: FROST,
  colors: frost,
};
