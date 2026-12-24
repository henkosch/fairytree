import { blank, glow, noise, onSurface, placesOf, settle } from 'magic-fairy-tree';

export default {
  title: { en: 'My Lantern', hu: 'A lámpásom' },
  defaults: { night: [0, 2, 20], lamp: [255, 150, 30], speed: 0.9, size_leds: 1.6 },
  colors(time, settings) {
    const picture = blank(settings, settings.night);
    const point = onSurface(settings.speed * time, 3 + 20 * noise(1, time / 4));
    glow(picture, placesOf(settings), point, settings.size_leds, settings.lamp, 1);
    return settle(picture);
  },
};
