import { TAU, ZTOP, blank, geo, glow, noise, onSurface, settle } from 'magic-fairy-tree';

// One light flies round the tree and leaves a tail.
/** Where it is at second t. Everything is worked out from the time alone, so
 * we can also ask where it was a moment ago. */
function where(t, p) {
  const height = 0.1 + 0.8 * noise(p.seed, t / 4);
  return onSurface(TAU * t / p.round_s, ZTOP * height, 0.3);
}
export default {
  title: { en: 'Comet', hu: 'Üstökös' },
  defaults: { core: [255, 190, 90], tail: [120, 20, 160], sky: [0, 1, 12], round_s: 7, tail_s: 1.6, seed: 4 },
  colors(t, p) {
    const G = geo(p), out = blank(p, p.sky);
    // The tail is thirty small lights where the head was before. Each stays on
    // its place and goes out: count in steps of time, not back from now.
    const step = p.tail_s / 30;
    for (let k = Math.ceil((t - p.tail_s) / step); k * step < t; k++) {
      const left = 1 - (t - k * step) / p.tail_s;  // 1 is new, 0 is gone
      glow(out, G, where(k * step, p), 0.8, p.tail, 0.45 * left ** 2);
    }
    glow(out, G, where(t, p), 1.3, p.core, 1.1);
    return settle(out);
  },
};
