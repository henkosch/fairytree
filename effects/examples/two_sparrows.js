import { TAU, ZTOP, blank, glow, mix, noise, onSurface, placesOf, rise, settle, trail } from 'magic-fairy-tree';

// Two small lights chase each other round the tree and drop glitter as they go.
export default {
  title: { en: 'Two Sparrows', hu: 'Két veréb' },
  story: {
    en: 'They have found the tree, and now nobody can stop them.',
    hu: 'Rátaláltak a fára, és most már nincs megállás.',
  },
  defaults: { night: [0, 2, 14], first: [255, 170, 60], second: [90, 190, 255], pace_s: 9, tail_s: 2.4, seed: 3 },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    [settings.first, settings.second].forEach((colour, bird) => {
      paintGlitter(picture, places, colour, bird, time, settings);
      glow(picture, places, sparrow(bird, time, settings), 1.1, colour, 1.2);
    });
    return settle(picture);
  },
};

/** Where a bird is at a moment. A function of the time, not of the frame before. */
function sparrow(bird, time, settings) {
  const turns = time / settings.pace_s + 0.09 * bird;  // the second one follows close behind
  const height = 0.05 + 0.85 * noise(settings.seed, 1.7 * turns);  // up and down as it likes
  const angle = TAU * turns + 2.5 * noise(settings.seed + 9, 2.3 * turns);  // round and round, never evenly
  return onSurface(angle, ZTOP * height, 0.3);
}

const VIOLET = [20, 0, 60];
/** The grains stay where the bird has dropped them. They come up softly, twinkle, turn violet and fade. */
function paintGlitter(picture, places, colour, bird, time, settings) {
  for (const { number, born, age } of trail(time, 0.06, settings.tail_s)) {
    const left = 1 - age / settings.tail_s;  // 1 is new, 0 is gone
    const twinkle = 0.3 + 0.7 * noise(settings.seed + 100 * bird + number, 4 * time);
    const strength = 0.5 * rise(age, 0, 0.1) * left ** 2 * twinkle;
    glow(picture, places, sparrow(bird, born, settings), 0.75, mix(VIOLET, colour, left), strength);
  }
}
