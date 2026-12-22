import { h01, noise, paintBy } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const pace = 0.3 + 0.5 * h01(number);
      const level = noise(number, pace * time) ** 3;
      return [255 * level, 90 * level, 8 * level];
    });
  },
};
