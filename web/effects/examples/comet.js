import { TAU, ZTOP, blank, glow, noise, onSurface, placesOf, settle } from 'magic-fairy-tree';

// One light flies round the tree and leaves a tail.
/** Where it is at a moment. Everything is worked out from the time alone, so
 * we can also ask where it was a moment ago. */
function where(time, settings) {
  const height = 0.1 + 0.8 * noise(settings.seed, time / 4);
  return onSurface(TAU * time / settings.round_s, ZTOP * height, 0.3);
}
export default {
  title: { en: 'Comet', hu: 'Üstökös' },
  defaults: { core: [255, 190, 90], tail: [120, 20, 160], sky: [0, 1, 12], round_s: 7, tail_s: 1.6, seed: 4 },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.sky);
    // The tail is thirty small lights where the head was before. Each stays on
    // its place and goes out: count in steps of time, not back from now.
    const step = settings.tail_s / 30;
    for (let grain = Math.ceil((time - settings.tail_s) / step); grain * step < time; grain++) {
      const left = 1 - (time - grain * step) / settings.tail_s;  // 1 is new, 0 is gone
      glow(picture, places, where(grain * step, settings), 0.8, settings.tail, 0.45 * left ** 2);
    }
    glow(picture, places, where(time, settings), 1.3, settings.core, 1.1);
    return settle(picture);
  },
};
