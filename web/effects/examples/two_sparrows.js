import { TAU, ZTOP, blank, glow, mix, noise, onSurface, placesOf, rise, settle } from 'magic-fairy-tree';

// Two small lights chase each other round the tree and drop glitter as they go.
const GRAIN_S = 0.06;  // a grain of glitter every so often

/** Where a bird is at a moment. A function of the time, not of the frame before. */
function where(bird, time, settings) {
  const turns = time / settings.pace_s + 0.09 * bird;  // the second one follows close behind
  const height = 0.05 + 0.85 * noise(settings.seed, 1.7 * turns);  // up and down as it likes
  const angle = TAU * turns + 2.5 * noise(settings.seed + 9, 2.3 * turns);  // round and round, never evenly
  return onSurface(angle, ZTOP * height, 0.3);
}
export default {
  title: { en: 'Two Sparrows', hu: 'Két veréb' },
  story: { en: 'They have found the tree, and now nobody can stop them.', hu: 'Rátaláltak a fára, és most már nincs megállás.' },
  defaults: { night: [0, 2, 14], first: [255, 170, 60], second: [90, 190, 255], pace_s: 9, tail_s: 2.4, seed: 3 },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    [settings.first, settings.second].forEach((tint, bird) => {
      // The grains were dropped at fixed moments and stay where they fell. They come up softly, twinkle and fade.
      for (let grain = Math.ceil((time - settings.tail_s) / GRAIN_S); grain * GRAIN_S < time; grain++) {
        const age = time - grain * GRAIN_S, left = 1 - age / settings.tail_s;
        const twinkle = 0.3 + 0.7 * noise(settings.seed + 100 * bird + grain, 4 * time);
        glow(picture, places, where(bird, grain * GRAIN_S, settings), 0.75, mix([20, 0, 60], tint, left), 0.5 * rise(age, 0, 0.1) * left ** 2 * twinkle);
      }
      glow(picture, places, where(bird, time, settings), 1.1, tint, 1.2);  // the bird itself
    });
    return settle(picture);
  },
};
