import { clamp, smooth, lerp3, dist3 } from '../lib/math.js';
import { h01, noise } from '../lib/random.js';
import { ZTOP, geo, onSecond, radiusAt, bulbId } from '../lib/tree.js';
import { settle, tintTo } from '../lib/light.js';

// Grandmother's fairy lights: warm bulbs, each its own shade, swell and
// fade each at its own random pace, while a few coloured lights wander about inside the tree.
const OLDLIGHTS = { pulse_s: 1.35, warm: [255, 92, 10], white: [255, 165, 72], seed: 1011 };
const WISPS = [[255, 0, 45], [0, 225, 75], [25, 75, 255], [190, 20, 255]];
function oldLights(t, p) {
  const wisps = WISPS.map((tint, k) => {
    const z = ZTOP * (0.42 + 0.34 * Math.sin(0.23 * t + 1.9 * k) + 0.08 * Math.sin(0.61 * t + k));
    const a = 0.42 * t * (k % 2 ? -1 : 1) + 1.6 * k + 0.9 * Math.sin(0.37 * t + 2 * k), r = radiusAt(z) * (0.62 + 0.3 * Math.sin(0.5 * t + 2.4 * k));
    return { tint, at: [r * Math.cos(a), r * Math.sin(a), z], glow: smooth(clamp(0.5 + 1.3 * Math.sin(0.19 * t + 1.57 * k), 0, 1)) };
  });
  return settle(geo(p).map((L, i) => {
    const id = bulbId(p, i), pace = p.pulse_s * (0.7 + 0.9 * h01(id * 3 + p.seed));
    const swell = 0.06 + 0.86 * smooth(clamp((noise(p.seed * 50 + id, t / pace + 50 * h01(id * 11)) - 0.15) / 0.75, 0, 1)), tint = lerp3(p.warm, p.white, h01(id * 7 + p.seed)), px = tint.map(v => v * swell);
    for (const w of wisps) tintTo(px, w.tint, w.glow * Math.exp(-0.5 * dist3(L, w.at) ** 2 / 3.2));
    return px;
  }));
}

export default {
  id: 'old_lights',
  mood: 'calm',
  defaults: OLDLIGHTS,
  colors: oldLights,
  second: onSecond,
};
