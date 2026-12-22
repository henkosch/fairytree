import { noise, paintBy } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    // t: seconds since the effect began
    const level = noise(1, t / 3);
    return paintBy(p, height => [255 * level, 90 * level * height, 0]);
  },
};
