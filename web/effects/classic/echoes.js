import { mod, dist3 } from '../lib/math.js';
import { geo, landmarks, wire, repeat } from '../lib/tree.js';
import { spot, canvas, blank, finish, glow, settle } from '../lib/light.js';

// Where the notes ring, for 200 LEDs.
const NOTES = [13, 96, 153, 57, 178, 120, 35, 75];
const ECHOES = { sky: [1, 2, 12], tint_1: [15, 137, 255], tint_2: [143, 53, 221], tint_3: [2, 210, 156], tint_4: [208, 122, 255], beat_s: 1.26, tempo: 0.6 };
function echoes(t, p) {
  t *= p.tempo;                       // 1 = the original pace
  const { step, size, length } = wire(p), sky = canvas(size, p.sky), tints = [p.tint_1, p.tint_2, p.tint_3, p.tint_4];
  const beat = Math.floor(t / p.beat_s);
  for (let k = beat - 3; k <= beat; k++) {
    const age = t - k * p.beat_s, origin = NOTES[mod(k, 8)] * length / 200;
    spot(sky, step, origin, 1.6, [158, 197, 250], Math.min(1, age * 5) * Math.exp(-age * 1.65));
    for (let ring = 0; ring < 2; ring++) {
      const a = (age - ring * 0.55) / 3.7;
      if (a > 0 && a < 1) {
        const strength = Math.sin(Math.PI * a) ** 0.8 * (1 - ring * 0.48);
        const radius = 72 * length / 200 * (1 - (1 - a) ** 1.6);
        for (const side of [-1, 1]) {
          const x = origin + side * radius;
          spot(sky, step, x, 1.15 + 2.7 * a, tints[mod(k, 4)], strength);
          spot(sky, step, x, 0.8, [94, 126, 117], strength ** 2);
        }
      }
    }
  }
  return repeat(p, finish(sky));
}

// Chimes: each note rings out from its bulb as a double wave of light
// spreading through the whole tree.
function echoes3d(t, p) {
  t *= p.tempo;
  const G = geo(p), out = blank(p, p.sky), tints = [p.tint_1, p.tint_2, p.tint_3, p.tint_4], beat = Math.floor(t / p.beat_s);
  for (let k = beat - 3; k <= beat; k++) {
    const age = t - k * p.beat_s, O = landmarks[Math.floor(NOTES[mod(k, 8)] * landmarks.length / 200)].slice(2);
    glow(out, G, O, 1.6, [158, 197, 250], Math.min(1, age * 5) * Math.exp(-age * 1.65));
    for (let ring = 0; ring < 2; ring++) {
      const a = (age - ring * 0.55) / 3.7;
      if (!(a > 0 && a < 1)) continue;
      const strength = Math.sin(Math.PI * a) ** 0.8 * (1 - ring * 0.48);
      const R = 26 * (1 - (1 - a) ** 1.6), width = 0.9 + 1.6 * a, tint = tints[mod(k, 4)];
      G.forEach((L, i) => {
        const d = dist3(L, O) - R;
        if (Math.abs(d) > 3 * width) return;
        const v = strength * Math.exp(-0.5 * (d / width) ** 2), core = strength ** 2 * Math.exp(-0.5 * (d / 0.8) ** 2);
        for (let c = 0; c < 3; c++) out[i][c] += tint[c] * v + [94, 126, 117][c] * core;
      });
    }
  }
  return settle(out);
}

export default [{
  id: 'echoes',
  mood: 'party',
  defaults: ECHOES,
  colors: echoes,
}, {
  id: 'echoes_3d',
  mood: 'party',
  defaults: ECHOES,
  colors: echoes3d,
}];
