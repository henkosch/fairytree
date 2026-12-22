import { TAU, clamp, smooth, lerp3, turnBy } from '../lib/math.js';
import { Random, noise } from '../lib/random.js';
import { ZTOP, strings, allLeds, geo, radiusAt, wide } from '../lib/tree.js';
import { blank, settle } from '../lib/light.js';

// Calm snowfall seen on the tree's surface. A flake lights the LEDs nearest
// to it whether they sit outside or deep between the branches, and shares
// the same amount of light among them, so it glides from LED to LED instead
// of blinking. Near flakes are bright and fast, far ones dim, blue and slow.
const SNOW_3D = {
  every_s: 0.42, speed_leds: 2.4, sway_leds: 0.8, melt_s: 7, size_leds: 0.85,
  night: [0, 0, 6], flake: [225, 232, 255], ice: [60, 110, 255], seed: 2412,
};
function snow3d(t, p) {
  const own = geo(p), others = strings.filter(s => s !== own), size = wide(p.size_leds), out = blank(p, p.night);
  const top = ZTOP + 2, slowest = 0.65 * p.speed_leds, lasts = top / slowest + p.melt_s;
  const reach = 3 * size, k2 = -0.5 / (size * size);
  // On a few LEDs fewer flakes, or they drown in them; among many LEDs a flake has more to share.
  const room = Math.min(1, allLeds.length / 250), plenty = Math.max(1, allLeds.length / 400);
  const breeze = 1.6 * (noise(p.seed + 1, t * 0.11) - 0.5);   // all of them lean together, slowly
  for (let k = Math.floor((t - lasts) / p.every_s); k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 53 + k), born = (k + r.random()) * p.every_s;
    // Snow comes in thicker and thinner spells.
    if (t < born || r.random() > (0.3 + 0.9 * noise(p.seed + 2, born * 0.07)) * room) continue;
    const near = r.random() ** 1.5, speed = p.speed_leds * (0.65 + 0.7 * near), power = 0.4 + 0.8 * near;
    const a0 = r.uniform(0, TAU), land = ZTOP * (1 - Math.sqrt(r.uniform(0.02, 0.98)));
    const wave = r.uniform(0.7, 1.2), phase = r.uniform(0, TAU), fall = (top - land) / speed;
    const age = Math.min(t - born, fall), rest = t - born - age;
    if (rest > p.melt_s) continue;
    const z = top - speed * age, round = Math.max(radiusAt(z), 1.5);
    const settling = smooth(clamp((fall - age) / 1.5, 0, 1));      // the last bit straight down onto the branch
    const a = a0 + settling * (p.sway_leds * Math.sin(wave * age + phase) + breeze) / round;
    const share = (G, use) => {
      for (let i = 0; i < G.length; i++) {
        const dz = G[i].z - z;
        if (dz > reach || dz < -reach) continue;
        const da = turnBy(G[i].angle, a) * round, d2 = dz * dz + da * da;
        if (d2 < reach * reach) use(i, Math.exp(k2 * d2));
      }
    };
    let sum = 0;
    const mine = [];
    share(own, (i, w) => { sum += w; mine.push([i, w]); });
    for (const G of others) share(G, (i, w) => { sum += w; });
    const u = rest / p.melt_s, melt = (1 - u) ** 1.6, cold = Math.min(1, 0.35 * (1 - near) + 1.2 * u);
    const glimmer = rest > 0 ? 0.5 * Math.exp(-0.5 * ((rest - r.uniform(1, 4)) / 0.18) ** 2) : 0;
    const light = (power * melt + glimmer) * smooth(clamp(age / 0.8, 0, 1)) * 1.7 * plenty / (sum + 0.35);
    const tint = lerp3(p.flake, p.ice, cold);
    for (const [i, w] of mine) for (let c = 0; c < 3; c++) out[i][c] += tint[c] * light * w;
  }
  return settle(out);
}

export default {
  id: 'snow_3d',
  mood: 'calm',
  defaults: SNOW_3D,
  colors: snow3d,
};
