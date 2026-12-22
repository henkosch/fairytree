import { Random, TAU, landmarks, likeFirst, mod, placesOf, rise, wide } from '../helpers.js';
import { finish } from '../lib/light.js';

// Fireflies that wander on the tree's surface, then fall into step.
const FIREFLIES = {
  night: [0, 3, 7], grass: [2, 7, 2], glow: [150, 235, 25], ember: [120, 38, 0], halo: [12, 38, 6],
  count: 30, seed: 839, period_min_s: 3.2, period_max_s: 7.5, rise_s: 0.22, hold_s: 0.12, fade_s: 0.55,
  core_leds: 0.8, halo_leds: 2.4, wander_leds: 7.0, bob_leds: 2.5, wander_min_s: 8.0, wander_max_s: 20.0,
  sync_every_s: 26.0, sync_beats: 4, sync_beat_s: 1.35, sync_speed: 16.0,
};
/** One light: up in rise_s, held for hold_s, then dying away. */
function flash(age, { rise_s, hold_s, fade_s }) {
  if (age < rise_s) return rise(age, 0, rise_s);
  return Math.min(1, Math.exp((rise_s + hold_s - age) / fade_s));
}
const swarmCache = new Map();
/** Each one's home is one of `homes` LEDs. */
function swarm(p, homes) {
  const key = [homes, p.count, p.seed, p.period_min_s, p.period_max_s, p.wander_min_s, p.wander_max_s].join();
  if (!swarmCache.has(key)) {
    const r = Random(p.seed), flies = [];
    for (let i = 0; i < p.count; i++)
      flies.push([Math.floor((i + r.random()) * homes / p.count), r.uniform(p.period_min_s, p.period_max_s), r.random(), r.uniform(0.55, 1),
        [0, 1, 2, 3].map(() => [r.uniform(0.5, 1), TAU / r.uniform(p.wander_min_s, p.wander_max_s), r.uniform(0, TAU)])]);
    swarmCache.set(key, flies);
  }
  return swarmCache.get(key);
}
/** They live around the `homes` and light the LEDs at the places G. */
function fireflies(t, p, G, homes) {
  let sync = 0, origin = null, start = 0;
  if (p.sync_every_s > 0) {
    const cycle = Math.floor(t / p.sync_every_s);
    start = cycle * p.sync_every_s + p.sync_every_s * 0.6;
    const local = t - start, span = p.sync_beats * p.sync_beat_s;
    if (local > -2 && local < span + 2) {
      origin = homes[Random(p.seed * 31 + cycle).randrange(homes.length)];
      sync = Math.min(1, (local + 2) / 2, (span + 2 - local) / 2);
    }
  }
  const out = [];
  for (let i = 0; i < G.length; i++) {
    const g = (0.5 + 0.5 * Math.sin(0.21 * t + i * 0.09)) ** 2;
    out.push([0, 1, 2].map(k => p.night[k] + p.grass[k] * g));
  }
  const tail = p.rise_s + p.hold_s + 5 * p.fade_s, halo = wide(p.halo_leds), reach = 3.2 * halo;
  const coreK = -0.5 / wide(p.core_leds) ** 2, haloK = -0.5 / halo ** 2;
  for (const [home, period, phase, bright, w] of swarm(p, homes.length)) {
    const { angle: a0, x: hx, y: hy, z: hz } = homes[home];
    const radius = Math.max(2, Math.hypot(hx, hy));
    const a = a0 + p.wander_leds * (w[0][0] * Math.sin(w[0][1] * t + w[0][2]) + w[1][0] * Math.sin(w[1][1] * t + w[1][2])) / 1.5 / radius;
    const x = radius * Math.cos(a), y = radius * Math.sin(a);
    const z = hz + p.bob_leds * (w[2][0] * Math.sin(w[2][1] * t + w[2][2]) + w[3][0] * Math.sin(w[3][1] * t + w[3][2])) / 1.5;
    const own = flash(mod(t / period + phase, 1) * period, p);
    let led = 0;
    if (origin) {
      const delay = Math.hypot(x - origin.x, y - origin.y, z - origin.z) / p.sync_speed;
      for (let k = 0; k < p.sync_beats; k++) {
        const age = t - (start + k * p.sync_beat_s + delay);
        if (age >= 0 && age < tail) led = Math.max(led, flash(age, p));
      }
    }
    const power = bright * ((1 - sync) * own + sync * led);
    if (power < 0.01) continue;
    // Hot yellow-green at the peak, cooling to amber as it fades.
    const heat = power ** 0.6;
    const core = [0, 1, 2].map(k => p.glow[k] * heat + p.ember[k] * (1 - heat));
    for (let i = 0; i < G.length; i++) {
      const L = G[i];
      if (Math.abs(L.z - z) > reach) continue;
      const d2 = (L.x - x) ** 2 + (L.y - y) ** 2 + (L.z - z) ** 2;
      if (d2 > reach * reach) continue;
      const c = power * Math.exp(coreK * d2), h = power * Math.exp(haloK * d2);
      for (let k = 0; k < 3; k++) out[i][k] += core[k] * c + p.halo[k] * h;
    }
  }
  return finish(out);
}

export default [{
  id: 'fireflies',
  mood: 'calm',
  defaults: FIREFLIES,
  colors: (t, p) => fireflies(t, p, likeFirst(p), likeFirst(p)),
  forString: (p, n) => ({ ...p, seed: p.seed + n - 1 }),
}, {
  id: 'fireflies_3d',
  mood: 'calm',
  defaults: { ...FIREFLIES, count: 60 },
  colors: (t, p) => fireflies(t, p, placesOf(p), landmarks),
}];
