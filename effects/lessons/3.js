import { noise, paintBy, shade } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    const level = noise(1, time / 3);
    return paintBy(settings, (height) => shade([255, 0, 200 * height], level));
  },
};
