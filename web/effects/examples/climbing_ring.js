import { ZTOP, mod, paintBy, soft } from 'magic-fairy-tree';

// A ring of light climbs the tree, and a new one follows.
export default {
  title: { en: 'Climbing Ring', hu: 'Emelkedő gyűrű' },
  defaults: { glow: [255, 120, 20], night: [6, 0, 24], speed_leds: 5, width_leds: 1.6, every_leds: 18 },
  colors(t, p) {
    // The faster something moves, the softer its edge has to be, or it jumps
    // from bulb to bulb.
    const width = soft(p.width_leds, p.speed_leds);
    return paintBy(p, (height, angle, L) => {
      // How far this LED is above the nearest ring: 0 is right on it.
      const above = mod(L[4] - p.speed_leds * t + p.every_leds / 2, p.every_leds) - p.every_leds / 2;
      const light = Math.exp(-0.5 * (above / width) ** 2);  // a bell curve: 1 on the ring, soft on both sides
      const fade = 0.4 + 0.6 * L[4] / ZTOP;  // brighter on its way up
      return p.night.map((v, c) => v + (p.glow[c] - v) * light * fade);
    });
  },
};
