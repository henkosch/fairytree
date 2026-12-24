/* A small still picture of a tree with its strings, each in a colour of its own,
 * to tell the trees apart: how large they are, and how the strings run.
 */
import { standard } from '../../../effects/engine/lib/tree.js';

const W = 132;
const H = 150;
const FOOT = 138;
const METRE = 62; // pixels for a metre
const SIDE = [0.676, -0.737]; // from the same side as the 3D picture
const TINTS = ['#ffb14a', '#5fb4ff', '#ff6f9f', '#7ee787', '#c79bff', '#ffe27a', '#6fe3d2', '#ff9270'];
const FIR = {
  nordmann: ['#22492f', '#1a3a26', 1],
  slim: ['#385a22', '#2c4a1c', 0.92],
  spruce: ['#335a63', '#28474f', 1.06],
};

/** The more lights there are, the smaller are the dots. */
function dotFor(count) {
  if (count > 600) return 0.9;
  return count > 150 ? 1.15 : 1.6;
}
/** `picture` is what readyTree() gives, `kind` one of KINDS (tree-choice.js). */
export function sketch({ layout, high = 1.48, base = 0 }, kind) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2 * W, height: 2 * H });
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  const strings = standard(layout);
  const all = strings.flat();
  const top = Math.max(...all.map(L => L.z));
  const wide = Math.max(1e-6, ...all.map(L => Math.hypot(L.x, L.y)));
  const k = METRE * Math.min(high / top, 0.88 / wide);
  const floor = FOOT - METRE * base;
  const foot = floor - 0.2 * METRE;
  const peak = floor - 0.3 * METRE - k * top - 0.12 * METRE;
  if (base) {
    g.fillStyle = '#3a2717';
    g.fillRect(W / 2 - 23, floor, 46, 3);
    g.fillRect(W / 2 - 2, floor, 4, FOOT - floor);
    g.fillRect(W / 2 - 12, FOOT - 1, 24, 2);
  }
  if (FIR[kind]) {
    const [light, dark, reach] = FIR[kind];
    const tiers = Math.max(5, Math.round((foot - peak) / 11));
    const radii = all.map(L => Math.hypot(L.x, L.y) / Math.max(0.15, 1 - (L.z / top) * 0.92)).sort((a, b) => a - b);
    const half = Math.max(8, 1.12 * reach * k * radii[Math.floor(0.9 * radii.length)]);
    g.fillStyle = '#231a14';
    g.fillRect(W / 2 - 7, foot + 2, 14, floor - foot - 2);
    for (let tier = tiers; tier >= 1; tier--) {
      const y = peak + ((foot - peak) * tier) / tiers;
      const r = (half * tier) / tiers + 2;
      const teeth = 3 + tier;
      g.fillStyle = tier % 2 ? light : dark;
      g.beginPath();
      g.moveTo(W / 2, y - (2.1 * (foot - peak)) / tiers);
      for (let i = 0; i <= 2 * teeth; i++) {
        const u = i / teeth - 1;
        g.lineTo(W / 2 + r * u, y + 3 - 3 * Math.abs(u) + (i % 2 ? -3 : 1));
      }
      g.fill();
    }
  }
  const place = ({ x, y, z }) => [W / 2 + k * (SIDE[0] * y + SIDE[1] * x), floor - 0.3 * METRE - k * z];
  const behind = ({ x, y }) => SIDE[0] * x - SIDE[1] * y < 0;
  const size = dotFor(all.length);
  for (const back of [true, false])
    strings.forEach((leds, s) => {
      g.fillStyle = TINTS[s % TINTS.length];
      for (const L of leds)
        if (behind(L) === back) {
          g.globalAlpha = back ? 0.3 : 1;
          g.beginPath();
          g.arc(...place(L), size, 0, 7);
          g.fill();
        }
    });
  return canvas;
}
