import { paintBy } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    return paintBy(settings, () => [255, 90, 8]);
  },
};
