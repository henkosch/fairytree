import { h01, noise, paintBy } from 'magic-fairy-tree';

export default {
  colors(t, p) {
    // id: the number of the LED, a different one for each
    return paintBy(p, (height, angle, L, id) => {
      const pace = 0.3 + 0.5 * h01(id);
      const level = noise(id, pace * t) ** 3;
      return [255 * level, 90 * level, 8 * level];
    });
  },
};
