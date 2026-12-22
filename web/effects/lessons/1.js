import { paintBy } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    return paintBy(p, () => [255, 90, 8]);
  },
};
