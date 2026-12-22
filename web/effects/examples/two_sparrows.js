import { TAU, ZTOP, blank, geo, glow, lerp3, noise, onSurface, rise, settle } from 'magic-fairy-tree';

// Two small lights chase each other round the tree and drop glitter as they go.
const GRAIN_S = 0.06;                                                          // a grain of glitter every so often

/** Where bird k is at time t. A function of the time, not of the frame before. */
function where(k, t, p) {
  const T = t / p.pace_s + 0.09 * k;                                           // the second one follows close behind
  const height = 0.05 + 0.85 * noise(p.seed, 1.7 * T);                         // up and down as it likes
  const angle = TAU * T + 2.5 * noise(p.seed + 9, 2.3 * T);                    // round and round, never evenly
  return onSurface(angle, ZTOP * height, 0.3);
}
export default {
  title: { en: 'Two Sparrows', hu: 'Két veréb' },
  story: { en: 'They have found the tree, and now nobody can stop them.', hu: 'Rátaláltak a fára, és most már nincs megállás.' },
  defaults: { night: [0, 2, 14], first: [255, 170, 60], second: [90, 190, 255], pace_s: 9, tail_s: 2.4, seed: 3 },
  colors(t, p) {
    const G = geo(p), out = blank(p, p.night);
    [p.first, p.second].forEach((tint, k) => {
      // The grains were dropped at fixed moments and stay where they fell. They come up softly, twinkle and fade.
      for (let g = Math.ceil((t - p.tail_s) / GRAIN_S); g * GRAIN_S < t; g++) {
        const age = t - g * GRAIN_S, left = 1 - age / p.tail_s;
        const twinkle = 0.3 + 0.7 * noise(p.seed + 100 * k + g, 4 * t);
        glow(out, G, where(k, g * GRAIN_S, p), 0.75, lerp3([20, 0, 60], tint, left), 0.5 * rise(age, 0, 0.1) * left ** 2 * twinkle);
      }
      glow(out, G, where(k, t, p), 1.1, tint, 1.2);                            // the bird itself
    });
    return settle(out);
  },
};
