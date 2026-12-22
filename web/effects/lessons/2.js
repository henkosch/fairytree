import { paintBy } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    // height: 0 at the foot of the tree, 1 at the top
    return paintBy(p, height => [255 * (1 - height), 0, 200 * height]);
  },
};
