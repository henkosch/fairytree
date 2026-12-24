import { paintBy } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    return paintBy(settings, (height) => [255 * (1 - height), 0, 200 * height]);
  },
};
