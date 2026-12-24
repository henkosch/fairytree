import { blank, glow, onSurface, placesOf, settle } from 'magic-fairy-tree';

export default {
  colors(time, settings) {
    const picture = blank(settings, [0, 2, 20]);  // the whole tree dark blue
    const point = onSurface(1, 14);  // angle, height
    glow(picture, placesOf(settings), point, 2, [255, 150, 30], 1);  // a light there
    return settle(picture);  // always the last step
  },
};
