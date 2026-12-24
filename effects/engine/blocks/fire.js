/* Flames licking up through the tree. The colours go from the coolest to the
 * hottest: deep where the fire ends, pale in its heart.
 */
import { REACH, ZTOP, fbm3, mix, noise, ramp, turned, uneven } from '../../helpers.js';
import { colors, number, size, speed } from './settings.js';

export default {
  id: 'fire', blend: 'add', strength: 0.9,
  settings: [
    colors('#960000', '#ff3200', '#ffa028'),
    speed(),
    size(),
    number('height', 0.2, 1.2, 0.05, 0.6),                   // as a share of the tree
  ],
  paint(time, settings, canvas) {
    const { seed } = settings, own = uneven(time * settings.speed ** 0.7, seed), scale = glowScale(settings.colors);
    const reach = settings.height * ZTOP * (0.8 + 0.4 * noise(seed + 1, 0.4 * own));
    canvas.places.forEach((place, index) => {
      const heat = heatAt(place, reach, own, settings);
      if (heat <= 0) return;
      const breath = canvas.breath(index, time * settings.speed, seed, 0.4);
      canvas.add(index, ramp(scale, heat), breath, Math.min(1, heat / 0.35));
    });
  },
};

/** Hot below, dark at `reach`, a little hotter near the trunk; restless clouds climb through it and turn. */
function heatAt(place, reach, own, settings) {
  const fine = 0.28 / Math.hypot(settings.size, 0.3 * settings.speed);          // the faster, the larger the flames
  const { x, y, z } = turned(place, 0.2 * own + 0.04 * place.z);
  const flames = fbm3(settings.seed, fine * x, fine * y, 0.55 * fine * z - 0.75 * own);
  const inner = 0.12 * (1 - Math.hypot(x, y) / REACH);
  return (1 - z / reach) * 0.85 + 1.7 * (flames - 0.5) + inner;
}
/** The colours as a scale from cold to hot, black at 0. More than three are mixed with their
 * neighbours, or a tongue of flame would run through all of them in a blink. */
function glowScale(list) {
  const last = list.length - 1, blend = Math.max(0, list.length - 3) / 5;
  const steps = list.map((colour, k) => {
    const beside = mix(list[Math.max(0, k - 1)], list[Math.min(last, k + 1)], 0.5);
    return [last === 0 ? 0.6 : 0.35 + 0.65 * k / last, mix(colour, beside, blend)];
  });
  return [[0, [0, 0, 0]], ...steps];
}
