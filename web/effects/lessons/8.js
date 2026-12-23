import { bell, cycle, distance, mix, onSurface, paintBy } from 'magic-fairy-tree';

export default {
  title: { en: 'My Wave', hu: 'A hullámom' },
  defaults: { night: [0, 2, 20], foam: [60, 160, 255], every_s: 5, speed_leds: 6 },
  colors(time, settings) {
    const start = onSurface(1, 5);
    const { age } = cycle(time, settings.every_s);  // seconds since the wave began
    return paintBy(settings, (height, angle, place) => {
      const away = distance(place, start) - settings.speed_leds * age;  // 0 where the wave is just now
      return mix(settings.night, settings.foam, bell(away, 1.5));
    });
  },
};
