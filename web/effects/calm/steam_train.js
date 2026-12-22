import { TAU, dist3, lerp3, turnBy } from '../lib/math.js';
import { h01, noise } from '../lib/random.js';
import { ZTOP, bulbId, geo, spiral, onTrunk } from '../lib/tree.js';
import { addTo, blank, cover, glints, glow, settle } from '../lib/light.js';
import { alive } from '../lib/time.js';
import { rise, soft } from '../blocks/tools.js';

// A little steam train climbs a spiral track round the tree, lit windows
// behind it, and leaves puffs of glowing smoke hanging in the branches. When
// it reaches the top it lights the star, and gold runs down over the tree.
// The star goes out slowly while the next train is already on its way.
const TURNS = 3.6, WAGON_GAP = 3.3, PUFF_S = 0.42, PUFF_LIFE_S = 5.5, GOLD_PACE = 8;

/** How far the engine of trip k has come: it puffs and pants, now quicker, now slower. */
function travelled(age, k, p) {
  const u = age / p.climb_s;
  return spiral(TURNS).length * (u + 0.07 * (noise(p.seed + k, 5 * u) - noise(p.seed + k, 0)));
}
/** When it reaches the star. */
function arrival(k, p) {
  let low = 0.8 * p.climb_s, high = 1.2 * p.climb_s;
  for (let i = 0; i < 18; i++) { const mid = (low + high) / 2; if (travelled(mid, k, p) < spiral(TURNS).length) low = mid; else high = mid; }
  return high;
}

function steamTrain(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 5]), track = spiral(TURNS), total = track.length, every = p.climb_s + p.rest_s;
  // The snow-blue rails, dim, so that one sees where the train will go.
  G.forEach((L, i) => {
    const lap = ZTOP / TURNS, q = L.z / ZTOP;
    const off = turnBy(TAU * TURNS * q, L.angle) / TAU * lap;                   // how far above or below the nearest rail
    addTo(out[i], p.rails, Math.exp(-0.5 * (off / 0.9) ** 2) * alive(t, p, bulbId(p, i), 0.75));
  });
  const now = Math.floor(t / every);
  for (let k = now - 1; k <= now; k++) {
    if (k < 0) continue;
    const age = t - k * every, there = arrival(k, p), since = age - there;
    // Smoke: each puff was let out at its own moment; it hangs there, swells, climbs a little and thins out.
    for (let n = Math.max(1, Math.ceil((age - PUFF_LIFE_S) / PUFF_S)); n * PUFF_S < Math.min(age, there); n++) {
      const old = age - n * PUFF_S, u = old / PUFF_LIFE_S, own = h01(p.seed * 997 + k * 211 + n);
      const at = track.at(travelled(n * PUFF_S, k, p), 0.5, 1.9 + 2.6 * (1 - Math.exp(-old / 2.2)));
      const tint = lerp3(lerp3([190, 120, 255], p.smoke, rise(old, 0, 1.2)), [20, 10, 120], u);
      glow(out, G, at, 0.85 + 1.1 * Math.sqrt(u), tint, (0.3 + 0.35 * own) * rise(old, 0, 0.35) * (1 - rise(u, 0.25, 1)));
    }
    // The train itself. Whoever arrives melts into the light of the star.
    const head = travelled(age, k, p), pace = total / p.climb_s;
    const shows = d => rise(d, -2, 1) * (1 - rise(d, total - 2.5, total));
    if (head - WAGON_GAP * (p.wagon_count + 1) < total) {
      for (let w = 1; w <= p.wagon_count; w++) {
        const d = head - 0.6 - WAGON_GAP * w, someone = 0.7 + 0.3 * noise(p.seed * 50 + w, 1.5 * t);
        cover(out, G, track.at(d, 0.3), soft(0.95, pace), p.windows.map(v => v * someone), shows(d));
      }
      cover(out, G, track.at(head - 0.8, 0.3), 1, [230, 14, 0], shows(head));                      // the fire in the engine
      glow(out, G, track.at(head + 4, 0.3), 1.9, p.lamp, 0.14 * shows(head + 1));                          // what the lamp shows of the way
      cover(out, G, track.at(head + 1, 0.3), 0.95, p.lamp, shows(head + 1));                        // the lamp
    }
    // The star. It is lit by the engine, and goes out while the next train climbs.
    if (since > 0 && since < p.rest_s + 14) {
      const lasts = 1 - rise(since, p.rest_s, p.rest_s + 13);
      const breath = 0.75 + 0.25 * noise(p.seed + 70, 1.6 * t);
      glow(out, G, onTrunk(ZTOP), 1.7, p.star, 1.5 * rise(since, 0, 0.5) * lasts * breath);
      glow(out, G, onTrunk(ZTOP - 1), 3.6, p.star, 0.4 * rise(since, 0, 1) * lasts * breath);
      G.forEach((L, i) => {
        const behind = GOLD_PACE * since - dist3(L, onTrunk(ZTOP)), id = bulbId(p, i);
        const front = Math.exp(-0.5 * (behind / soft(1.5, GOLD_PACE)) ** 2);
        const dust = behind > 0 ? rise(behind, 0, 3) * Math.exp(-behind / (3.5 * GOLD_PACE)) : 0;
        addTo(out[i], p.star, 0.5 * front * Math.exp(-since / 2.5));
        if (dust > 0.02) addTo(out[i], p.star, 1.1 * dust * glints(t, id * 7 + p.seed, 1.6, 0.5, 0.12, 0.45));
      });
    }
  }
  return settle(out);
}

export default {
  id: 'steam_train',
  mood: 'calm',
  defaults: {
    rails: [0, 10, 44], windows: [255, 105, 12], lamp: [255, 215, 140], smoke: [120, 60, 255], star: [255, 175, 50],
    climb_s: 26, rest_s: 8, wagon_count: 4, seed: 5,
  },
  colors: steamTrain,
};
