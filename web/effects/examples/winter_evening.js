import {
  addTo, alive, bulbId, chanceOf, clamp, distance, glints, noise3, onSurface, placesOf, settle, tintTo,
} from 'magic-fairy-tree';

// Three layers, one over the other: a dark one, one that carries the picture,
// and a few bright points.
export default {
  title: { en: 'Winter Evening', hu: 'Téli este' },
  mood: 'calm',
  defaults: { night: [4, 14, 80], mist: [30, 110, 190], lamp: [255, 110, 15], ice: [200, 225, 255], drift_s: 3, seed: 6 },
  colors(time, settings) {
    // The place of the lamps does not change: their angle and height come from the seed.
    const lamps = [0, 1, 2, 3, 4].map(count => onSurface(0.8 + 1.257 * count + 0.6 * chanceOf(settings.seed + count), 3 + 4 * count, 0));
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index), { x, y, z } = place;
      // 1. The night, in which every bulb breathes a little by itself.
      const colour = settings.night.map(value => value * 0.5 * alive(time, settings, number, 0.8));
      // 2. Fog that drifts: noise in space, and the time moves the place where we look.
      const thick = noise3(settings.seed, 0.22 * x + time / settings.drift_s, 0.22 * y, 0.22 * z - 0.3 * time / settings.drift_s);
      addTo(colour, settings.mist, 0.9 * clamp(3 * (thick - 0.5), 0, 1));
      // ... and the lamps shine through it. tintTo covers what is there, addTo adds to it.
      lamps.forEach((lamp, count) => tintTo(colour, settings.lamp, Math.exp(-0.5 * (distance(place, lamp) / 1.3) ** 2) * (0.75 + 0.25 * noise3(count, time, 0, 0))));
      // 3. Frost that catches the light now and then.
      addTo(colour, settings.ice, 0.7 * glints(time, number + 100 * settings.seed, 5, 0.3, 0.12, 0.35));
      return colour;
    }));
  },
};
