import { TAU, mod, dist3 } from '../lib/math.js';
import { Random } from '../lib/random.js';
import { ZTOP, geo, radiusAt, onSurface, wire, repeat } from '../lib/tree.js';
import { spot, canvas, blank, finish, glow, settle } from '../lib/light.js';

const STARFORGE = { sky: [2, 1, 21], cyan: [0, 155, 214], rose: [205, 5, 65], cycle_s: 6.4 };
function starforge(t, p) {
  const { step, size, length } = wire(p), sky = canvas(size, p.sky), CYCLE = p.cycle_s;
  const forges = Math.max(1, Math.round(length / 50)), apart = length / forges;
  for (let j = 0; j < forges; j++) {
    const x0 = t + j * CYCLE / forges + 2.5;
    const cycle = Math.floor(x0 / CYCLE), age = x0 - cycle * CYCLE;
    const mid = apart * j + 24 + 6 * Math.sin(cycle * 2.4 + j * 1.7);
    const dt = age - 2.65;
    if (dt < 0.22) {
      const travel = Math.max(0, -dt);
      const power = Math.min(1, age / 0.55, Math.max(0, 1 - dt / 0.22));
      for (const [side, tint] of [[-1, p.cyan], [1, p.rose]]) {
        const x = mid + side * (13 * travel - 1.65 * travel ** 2);
        for (let k = 0; k < 11; k++) spot(sky, step, x + side * k, 1.15, tint, power * 0.49 * Math.exp(-k / 3.5));
        spot(sky, step, x, 0.85, [115, 93, 65], power);
      }
    }
    if (dt > -0.28) spot(sky, step, mid, 2.1, [255, 200, 104], Math.exp(-0.5 * (dt / 0.21) ** 2));
    if (dt > 0) {
      const power = Math.min(1, dt / 0.19) * Math.max(0, 1 - dt / 2.3) ** 1.25;
      for (const side of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const r = (28 - k * 7) * (1 - Math.exp(-1.35 * dt));
          spot(sky, step, mid + side * r, 1.22 - k * 0.2, [255, 126 + 24 * k, 18 + 18 * k], power);
        }
      for (let k = 0; k < 11; k++) {
        const x = mid + 22 * Math.sin(17 * k + 3 * j + cycle);
        const a = (dt - 0.35 - mod(k * 0.691 + j * 0.22, 2.55)) / 0.67;
        if (a > 0 && a < 1) spot(sky, step, x, 0.61, [205, 122, 34], Math.sin(Math.PI * a) ** 2);
      }
    }
  }
  return repeat(p, finish(sky));
}

// Two lights race round the tree towards each other and meet in a golden
// flash; rings of gold spread over the tree from there, and sparks.
function starforge3d(t, p) {
  const G = geo(p), out = blank(p, p.sky), CYCLE = p.cycle_s;
  for (let j = 0; j < 4; j++) {
    const x0 = t + j * CYCLE / 4 + 2.5, cycle = Math.floor(x0 / CYCLE), age = x0 - cycle * CYCLE;
    const r = Random(9100 + cycle * 4 + j);
    const a0 = r.uniform(0, TAU), z0 = ZTOP * (1 - Math.sqrt(r.uniform(0.05, 0.85))), mid = onSurface(a0, z0);
    const round = Math.max(radiusAt(z0), 1.5), dt = age - 2.65;
    if (dt < 0.22) {
      const travel = Math.max(0, -dt), power = Math.min(1, age / 0.55, Math.max(0, 1 - dt / 0.22));
      const d = 0.6 * (13 * travel - 1.65 * travel ** 2);
      for (const [side, tint] of [[-1, p.cyan], [1, p.rose]]) {
        for (let k = 0; k < 8; k++) glow(out, G, onSurface(a0 + side * (d + 0.9 * k) / round, z0), 0.8, tint, power * 0.49 * Math.exp(-k / 3.5));
        glow(out, G, onSurface(a0 + side * d / round, z0), 0.7, [115, 93, 65], power);
      }
    }
    if (dt > -0.28) glow(out, G, mid, 1.8, [255, 200, 104], Math.exp(-0.5 * (dt / 0.21) ** 2));
    if (dt > 0) {
      const power = Math.min(1, dt / 0.19) * Math.max(0, 1 - dt / 2.3) ** 1.25;
      if (power > 0.003) G.forEach((L, i) => {
        const d = dist3(L, mid);
        for (let k = 0; k < 3; k++) {
          const R = (11 - 2.5 * k) * (1 - Math.exp(-1.35 * dt)), v = power * Math.exp(-0.5 * ((d - R) / (1 - 0.15 * k)) ** 2);
          out[i][0] += 255 * v; out[i][1] += (126 + 24 * k) * v; out[i][2] += (18 + 18 * k) * v;
        }
      });
      for (let k = 0; k < 11; k++) {
        const a = (dt - 0.35 - mod(k * 0.691 + j * 0.22, 2.55)) / 0.67;
        if (a > 0 && a < 1) glow(out, G, onSurface(a0 + 9 * Math.sin(17 * k + 3 * j + cycle) / round, z0 + 6 * Math.sin(11 * k + j + 2 * cycle)), 0.6, [205, 122, 34], Math.sin(Math.PI * a) ** 2);
      }
    }
  }
  return settle(out);
}

export default [{
  id: 'starforge',
  mood: 'party',
  defaults: STARFORGE,
  colors: starforge,
}, {
  id: 'starforge_3d',
  mood: 'party',
  defaults: STARFORGE,
  colors: starforge3d,
}];
