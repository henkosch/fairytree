import { blank, geo, glow, noise, onSurface, settle } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    const out = blank(p, [0, 2, 20]);
    const place = onSurface(0.9 * t, 3 + 20 * noise(1, t / 4));
    glow(out, geo(p), place, 1.6, [255, 150, 30]);
    return settle(out);
  },
};
