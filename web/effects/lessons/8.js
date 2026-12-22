import { Random, addTo, dist3, geo, landmarks, rise, settle } from 'magic-fairy-tree';

export default {
  title: { en: 'My Waves', hu: 'A hullámaim' },
  defaults: { night: [0, 2, 20], foam: [60, 160, 255], every_s: 3, speed_leds: 5, seed: 1 },
  colors(time, settings) {
    // Which waves can be seen now? A wave is forgotten after 5 seconds.
    const waves = [];
    const newest = Math.floor(time / settings.every_s);
    for (let count = newest - 4; count <= newest; count++) {
      const chance = Random(settings.seed + count);
      const age = time - (count + chance.random()) * settings.every_s;
      if (age > 0 && age < 5) waves.push({ age, start: chance.choice(landmarks).slice(2) });
    }
    // The colour of each light: the night, and what the waves add to it.
    return settle(geo(settings).map((place) => {
      const colour = [...settings.night];
      for (const { age, start } of waves) {
        const away = dist3(place, start) - settings.speed_leds * age;  // 0 where the wave is
        const strength = rise(age, 0, 0.3) * (1 - rise(age, 2, 5));
        addTo(colour, settings.foam, strength * Math.exp(-0.5 * (away / 1.8) ** 2));
      }
      return colour;
    }));
  },
};
