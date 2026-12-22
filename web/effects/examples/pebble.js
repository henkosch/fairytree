import { Random, addTo, dist3, geo, landmarks, lerp3, rise, settle, soft } from 'magic-fairy-tree';

// A pebble falls into still water: a wave spreads from a point of the tree.
export default {
  title: { en: 'Pebble', hu: 'Kavics a vízben' },
  mood: 'calm',
  defaults: { water: [0, 8, 40], foam: [40, 200, 255], every_s: 3.5, speed_leds: 5, seed: 2 },
  colors(t, p) {
    const lasts = 6, width = soft(1.3, p.speed_leds), waves = [];
    // The waves that can still be seen. Everything about number k comes from k.
    for (let k = Math.floor((t - lasts) / p.every_s) - 1; k <= t / p.every_s; k++) {
      const r = Random(p.seed * 100 + k), age = t - (k + r.random()) * p.every_s;
      if (age >= 0 && age < lasts) waves.push({ from: r.choice(landmarks), age });
    }
    return settle(geo(p).map(L => {
      const px = [...p.water];
      for (const { from, age } of waves) {
        const away = dist3(L, from.slice(2)) - p.speed_leds * age;  // 0 where the wave is just now
        const fade = rise(age, 0, 0.3) * (1 - rise(age, 1, lasts));  // it begins softly and tires
        addTo(px, lerp3([255, 255, 255], p.foam, rise(age, 0, 0.8)), 0.9 * fade * Math.exp(-0.5 * (away / width) ** 2));
      }
      return px;
    }));
  },
};
