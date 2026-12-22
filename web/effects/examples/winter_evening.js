import { addTo, alive, bulbId, clamp, dist3, geo, glints, h01, noise3, onSurface, settle, tintTo } from 'magic-fairy-tree';

// Three layers, one over the other: a dark one, one that carries the picture,
// and a few bright points.
export default {
  title: { en: 'Winter Evening', hu: 'Téli este' },
  mood: 'calm',
  defaults: { night: [4, 14, 80], mist: [30, 110, 190], lamp: [255, 110, 15], ice: [200, 225, 255], drift_s: 3, seed: 6 },
  colors(t, p) {
    // The place of the lamps does not change: their angle and height come from the seed.
    const lamps = [0, 1, 2, 3, 4].map(k => onSurface(0.8 + 1.257 * k + 0.6 * h01(p.seed + k), 3 + 4 * k, 0));
    return settle(geo(p).map((L, i) => {
      const id = bulbId(p, i), [, , x, y, z] = L;
      // 1. The night, in which every bulb breathes a little by itself.
      const px = p.night.map(v => v * 0.5 * alive(t, p, id, 0.8));
      // 2. Fog that drifts: noise in space, and the time moves the place where we look.
      const thick = noise3(p.seed, 0.22 * x + t / p.drift_s, 0.22 * y, 0.22 * z - 0.3 * t / p.drift_s);
      addTo(px, p.mist, 0.9 * clamp(3 * (thick - 0.5), 0, 1));
      // ... and the lamps shine through it. tintTo covers what is there, addTo adds to it.
      lamps.forEach((lamp, k) => tintTo(px, p.lamp, Math.exp(-0.5 * (dist3(L, lamp) / 1.3) ** 2) * (0.75 + 0.25 * noise3(k, t, 0, 0))));
      // 3. Frost that catches the light now and then.
      addTo(px, p.ice, 0.7 * glints(t, id + 100 * p.seed, 5, 0.3, 0.12, 0.35));
      return px;
    }));
  },
};
