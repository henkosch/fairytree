import { Random, addTo, distance, onSurface, paintBy } from 'magic-fairy-tree';

export default {
  title: { en: 'My Waves', hu: 'A hullámaim' },
  defaults: { night: [0, 2, 20], foam: [60, 160, 255], every_s: 2.5, speed_leds: 6, seed: 1 },
  colors(time, settings) {
    const newest = Math.floor(time / settings.every_s);
    const waves = [];
    for (let count = newest - 2; count <= newest; count++) {
      const chance = Random(settings.seed + count);
      const start = onSurface(6.28 * chance.random(), 27 * chance.random());
      waves.push({ start, age: time - count * settings.every_s });
    }
    return paintBy(settings, (height, angle, place) => {
      const colour = [...settings.night];
      for (const wave of waves) {
        const away = Math.abs(distance(place, wave.start) - settings.speed_leds * wave.age);
        if (away < 3) addTo(colour, settings.foam, 1 - away / 3);
      }
      return colour;
    });
  },
};
