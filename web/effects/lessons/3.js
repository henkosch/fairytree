import { noise, paintBy } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    const level = noise(1, time / 3);
    return paintBy(settings, (height) => [255 * level, 0, 200 * height * level]);
  },
};
