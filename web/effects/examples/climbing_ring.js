import { bell, mix, mod, paintBy, shade, soft } from 'magic-fairy-tree';

// A ring of light climbs the tree, and a new one follows.
export default {
  title: { en: 'Climbing Ring', hu: 'Emelkedő gyűrű' },
  defaults: { ring: [255, 120, 20], night: [6, 0, 24], speed_leds: 5, width_leds: 1.6, every_leds: 18 },
  colors(time, settings) {
    // The faster something moves, the softer its edge has to be, or it jumps
    // from bulb to bulb.
    const width = soft(settings.width_leds, settings.speed_leds);
    return paintBy(settings, (height, angle, place) => {
      // How far the last ring is above this light, and how far the next one is below it.
      const above = mod(settings.speed_leds * time - place.z, settings.every_leds);
      const below = settings.every_leds - above;
      const light = bell(Math.min(above, below), width);  // 1 on the ring, soft on both sides
      return mix(settings.night, shade(settings.ring, 0.4 + 0.6 * height), light);  // brighter on its way up
    });
  },
};
