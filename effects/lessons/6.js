import { blank, glow, noise, onSurface, placesOf, settle } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    const picture = blank(settings, [0, 2, 20]);
    const point = onSurface(0.9 * time, 3 + 20 * noise(1, time / 4));
    glow(picture, placesOf(settings), point, 1.6, [255, 150, 30], 1);
    return settle(picture);
  },
};
