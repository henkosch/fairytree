import { blank, geo, glow, onSurface, settle } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    const out = blank(p, [0, 2, 20]);              // the whole tree dark blue
    const place = onSurface(1, 14);                // a place on the tree: direction, height
    glow(out, geo(p), place, 2, [255, 150, 30]);   // a light there, of size 2
    return settle(out);                            // always the last step
  },
};
