import { chanceOf, noise, paintBy, shade } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const pace = 0.3 + 0.5 * chanceOf(number);
      const level = noise(number, pace * time) ** 3;
      return shade([255, 90, 8], level);
    });
  },
};
