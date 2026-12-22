import { ZTOP, mod, paintBy, soft } from 'magic-fairy-tree';

// A ring of light climbs the tree, and a new one follows.
export default {
  title: { en: 'Climbing Ring', hu: 'Emelkedő gyűrű' },
  defaults: { glow: [255, 120, 20], night: [6, 0, 24], speed_leds: 5, width_leds: 1.6, every_leds: 18 },
  colors(time, settings) {
    // The faster something moves, the softer its edge has to be, or it jumps
    // from bulb to bulb.
    const width = soft(settings.width_leds, settings.speed_leds);
    return paintBy(settings, (height, angle, place) => {
      // How far this LED is above the nearest ring: 0 is right on it.
      const above = mod(place[4] - settings.speed_leds * time + settings.every_leds / 2, settings.every_leds) - settings.every_leds / 2;
      const light = Math.exp(-0.5 * (above / width) ** 2);  // a bell curve: 1 on the ring, soft on both sides
      const fade = 0.4 + 0.6 * place[4] / ZTOP;  // brighter on its way up
      return settings.night.map((value, part) => value + (settings.glow[part] - value) * light * fade);
    });
  },
};
