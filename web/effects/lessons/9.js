import { addTo, bell, distance, happenings, paintBy } from 'magic-fairy-tree';

export default {
  title: { en: 'My Waves', hu: 'A hullámaim' },
  defaults: { night: [0, 2, 20], foam: [60, 160, 255], every_s: 2.5, speed_leds: 6, seed: 1 },
  colors(time, settings) {
    const waves = happenings(time, { every: settings.every_s, lasts: 5, seed: settings.seed });
    return paintBy(settings, (height, angle, place) => {
      const colour = [...settings.night];
      for (const wave of waves) {
        const away = distance(place, wave.point) - settings.speed_leds * wave.age;
        addTo(colour, settings.foam, bell(away, 1.5));
      }
      return colour;
    });
  },
};
