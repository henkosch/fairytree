import { Random, addTo, dist3, geo, landmarks, rise, settle } from 'magic-fairy-tree';

export default {
  title: 'My waves',
  defaults: { night: [0, 2, 20], glow: [60, 160, 255], every_s: 3, speed_leds: 5, seed: 1 },
  colors(t, p) {
    const waves = [];
    for (let n = Math.floor(t / p.every_s) - 2; n <= t / p.every_s; n++) {
      const chance = Random(p.seed + n);  // the same for the same number
      const age = t - (n + chance.random()) * p.every_s;
      if (age > 0 && age < 5) waves.push({ age, place: chance.choice(landmarks).slice(2) });
    }
    return settle(geo(p).map(L => {
      const px = [...p.night];
      for (const { age, place } of waves) {
        const away = dist3(L, place) - p.speed_leds * age;
        const fade = rise(age, 0, 0.3) * (1 - rise(age, 2, 5));
        addTo(px, p.glow, fade * Math.exp(-0.5 * (away / 1.8) ** 2));
      }
      return px;
    }));
  },
};
