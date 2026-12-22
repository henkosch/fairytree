import { TAU, smooth, lerp3 } from '../lib/math.js';
import { h01, noise } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt, onSurface, bulbId } from '../lib/tree.js';
import { glow, settle, addTo } from '../lib/light.js';

// Silent Night, played by the tree: every note rings on small bells around
// it, as high up as its pitch, and dies away slowly.
const SILENT = { eighth_s: 0.4, rest: 10, low: [255, 80, 8], mid: [255, 170, 80], high: [150, 185, 255], night: [0, 2, 16], bass: [120, 14, 0], seed: 1022 };
// [step of the scale from the low C, length in eighths]
const SILENT_TUNE = [
  [4, 3], [5, 1], [4, 2], [2, 6], [4, 3], [5, 1], [4, 2], [2, 6], [8, 4], [8, 2], [6, 6], [7, 4], [7, 2], [4, 6],
  [5, 4], [5, 2], [7, 3], [6, 1], [5, 2], [4, 3], [5, 1], [4, 2], [2, 6], [5, 4], [5, 2], [7, 3], [6, 1], [5, 2], [4, 3], [5, 1], [4, 2], [2, 6],
  [8, 4], [8, 2], [10, 3], [8, 1], [6, 2], [7, 6], [9, 6], [7, 3], [4, 1], [2, 2], [4, 3], [3, 1], [1, 2], [0, 12]];
const SILENT_AT = [];
 let silentEighths = 0;
for (const [, len] of SILENT_TUNE) { SILENT_AT.push(silentEighths); silentEighths += len; }
function silentNight(t, p) {
  const G = geo(p), length = silentEighths + p.rest, at = t / p.eighth_s, verse = Math.floor(at / length), now = at - verse * length;
  const bar = now / 6, soft = now < silentEighths ? 0.5 + 0.5 * Math.cos(TAU * (bar - 0.12)) : 0;
  const out = G.map((L, i) => {
    const id = bulbId(p, i), px = p.night.map(v => v * (0.4 + 0.6 * noise(p.seed + id, 0.8 * t)));
    addTo(px, p.bass, 0.75 * soft * Math.exp(-L[4] / 3.5));
    return px;
  });
  SILENT_TUNE.forEach(([step, len], n) => {
    let age = (now - SILENT_AT[n]) * p.eighth_s;
    if (age < 0) age += length * p.eighth_s;                       // the last note rings into the next verse
    const ring = 0.7 + 0.32 * len * p.eighth_s;
    if (age > 5 * ring || (verse === 0 && now < SILENT_AT[n])) return;
    const loud = smooth(Math.min(1, age / 0.13)) * Math.exp(-Math.max(0, age - 0.13) / ring);
    const u = step / 10, z = ZTOP * (0.1 + 0.8 * u), tint = u < 0.5 ? lerp3(p.low, p.mid, 2 * u) : lerp3(p.mid, p.high, 2 * u - 1);
    // Single bells with dark between them, never a closed band.
    const bells = Math.max(2, Math.round(radiusAt(z))), shift = h01(p.seed + n) * TAU;
    for (let b = 0; b < bells; b++) glow(out, G, onSurface(shift + b * TAU / bells, z + 2.6 * (h01(p.seed * 7 + n * 11 + b) - 0.5)), 0.8 + 0.25 * age / ring, tint, 1.35 * loud);
  });
  return settle(out);
}

export default {
  id: 'silent_night',
  mood: 'calm',
  defaults: SILENT,
  colors: silentNight,
  second: onSecond,
};
