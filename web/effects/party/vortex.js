import { TAU, clamp, smooth, lerp3, dist3 } from '../lib/math.js';
import { ZTOP, geo, onSecond, bulbId } from '../lib/tree.js';
import { settle, glints, paintBy, addTo } from '../lib/light.js';

// A whirlwind winds itself tighter and faster, is sucked up into the tip,
// and bursts down over the tree as sparkling dust.
const VORTEX = { cycle_s: 18, spin_s: 12.5, arms: 2, teal: [0, 215, 160], blue: [15, 35, 255], white: [225, 255, 245], seed: 955 };
function vortex(t, p) {
  const cycle = Math.floor(t / p.cycle_s), s = t - cycle * p.cycle_s, G = geo(p);
  if (s < p.spin_s) {
    const u = s / p.spin_s, turned = TAU * (0.12 * s + 0.36 * s * u * u / 1.5), twist = TAU * (0.7 + 1.3 * u * u);
    const drain = smooth(clamp((s - p.spin_s + 1.3) / 1.3, 0, 1)), come = smooth(clamp(s / 1.5, 0, 1));
    return paintBy(p, (h, a) => {
      const at = p.arms * (a - turned + twist * h), arm = Math.exp((2 + 2 * u) * (Math.cos(at) - 1)), px = [0, 0, 5];
      const kept = smooth(clamp((h - 1.15 * drain + 0.15) / 0.15, 0, 1)) * come;
      addTo(px, lerp3(p.blue, p.teal, 0.5 + 0.5 * Math.cos(at + 0.9)), arm * (0.55 + 0.5 * u) * kept);
      addTo(px, p.white, (0.25 + 0.6 * u) * Math.exp(16 * (Math.cos(at - 0.35) - 1)) * kept);
      addTo(px, p.white, 1.2 * drain * Math.exp(-(((h - 1.1 * drain) / 0.12) ** 2)));
      return px;
    });
  }
  const age = s - p.spin_s, tip = [0, 0, ZTOP], front = 11 * age;
  return settle(G.map((L, i) => {
    const e = dist3(L, tip) - front, px = [0, 0, 5], since = -e / 11;
    const fade = 1 - smooth(clamp((age - 3.4) / 2, 0, 1));
    addTo(px, p.white, 1.3 * Math.exp(-0.5 * (e / 1.5) ** 2) * Math.exp(-age / 3));
    if (e < 0) {
      addTo(px, lerp3(p.teal, p.blue, clamp(since / 2, 0, 1)), 0.7 * Math.exp(-since / 0.9) * fade);
      addTo(px, p.white, 0.9 * glints(t, p.seed * 1000 + bulbId(p, i) * 5, 0.8, 0.6, 0.05, 0.16) * Math.exp(-since / 2) * fade);
    }
    return px;
  }));
}

export default {
  id: 'vortex',
  mood: 'party',
  defaults: VORTEX,
  colors: vortex,
  second: onSecond,
};
