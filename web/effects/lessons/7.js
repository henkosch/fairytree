import { blank, geo, glow, noise, onSurface, settle } from 'magic-fairy-tree';

export default {
  title: 'My lantern',
  defaults: { night: [0, 2, 20], glow: [255, 150, 30], speed: 0.9, size_leds: 1.6 },
  colors(t, p) {
    const out = blank(p, p.night);
    const place = onSurface(p.speed * t, 3 + 20 * noise(1, t / 4));
    glow(out, geo(p), place, p.size_leds, p.glow);
    return settle(out);
  },
};
