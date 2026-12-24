import {
  TAU, addTo, alive, bell, bulbId, distance, glints, noise, noise3, onSurface, ownSeed, placesOf, rise, settle, shade,
  tintTo,
} from 'magic-fairy-tree';

// Three layers, one over the other: a dark one, one that carries the picture,
// and a few bright points.
export default {
  title: { en: 'Winter Evening', hu: 'Téli este' },
  mood: 'calm',
  defaults: {
    night: [4, 14, 80], mist: [30, 110, 190], lamp: [255, 110, 15], ice: [200, 225, 255],
    drift_s: 3,
    seed: 6,
  },
  colors(time, settings) {
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index);
      // 1. The night, in which every bulb breathes a little by itself.
      const colour = shade(settings.night, 0.5 * alive(time, settings, number, 0.8));
      // 2. Fog that drifts, and the lamps shine through it. addTo adds to what
      // is there, tintTo covers it.
      addTo(colour, settings.mist, 0.9 * fogAt(place, time, settings));
      LAMPS.forEach((lamp, count) => {
        const flicker = 0.75 + 0.25 * noise(settings.seed + count, time);
        tintTo(colour, settings.lamp, flicker * bell(distance(place, onSurface(lamp.angle, lamp.z)), 1.3));
      });
      // 3. Frost that catches the light now and then.
      addTo(colour, settings.ice, 0.7 * glints(time, ownSeed(settings, index), 5, 0.3, 0.12, 0.35));
      return colour;
    }));
  },
};

/** Five lamps wind up round the tree. */
const LAMPS = [0, 1, 2, 3, 4].map((count) => ({ angle: 0.8 + TAU / 5 * count, z: 3 + 4 * count }));

/** How thick the fog is at a light: noise in space, and the time moves the place where we look. */
function fogAt({ x, y, z }, time, settings) {
  const drift = time / settings.drift_s;
  return rise(noise3(settings.seed, 0.22 * x + drift, 0.22 * y, 0.22 * z - 0.3 * drift), 0.5, 0.85);
}
