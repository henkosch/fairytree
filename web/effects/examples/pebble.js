import { Random, addTo, distance, landmarks, mix, placesOf, rise, settle, soft } from 'magic-fairy-tree';

// A pebble falls into still water: a wave spreads from a point of the tree.
export default {
  title: { en: 'Pebble', hu: 'Kavics a vízben' },
  mood: 'calm',
  defaults: { water: [0, 8, 40], foam: [40, 200, 255], every_s: 3.5, speed_leds: 5, seed: 2 },
  colors(time, settings) {
    const lasts = 6, width = soft(1.3, settings.speed_leds), waves = [];
    // The waves that can still be seen. Everything about a wave comes from its number.
    for (let count = Math.floor((time - lasts) / settings.every_s) - 1; count <= time / settings.every_s; count++) {
      const chance = Random(settings.seed * 100 + count), age = time - (count + chance.random()) * settings.every_s;
      if (age >= 0 && age < lasts) waves.push({ from: chance.choice(landmarks), age });
    }
    return settle(placesOf(settings).map(place => {
      const colour = [...settings.water];
      for (const { from, age } of waves) {
        const away = distance(place, from) - settings.speed_leds * age;  // 0 where the wave is just now
        const fade = rise(age, 0, 0.3) * (1 - rise(age, 1, lasts));  // it begins softly and tires
        addTo(colour, mix([255, 255, 255], settings.foam, rise(age, 0, 0.8)), 0.9 * fade * Math.exp(-0.5 * (away / width) ** 2));
      }
      return colour;
    }));
  },
};
