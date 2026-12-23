/* Northern lights: curtains fold round the tree, rays hang straight down in
 * them. The first colour burns low, the second high up, a third at the top.
 */
import { bell, lighter, mix, noise } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { crests } from '../lib/curves.js';
import { colors, number, size, speed } from './settings.js';

export default {
  id: 'curtains', blend: 'add', strength: 0.9,
  settings: [
    { ...colors('#00be69', '#8c00aa'), max: 3 },
    speed(),
    size(),
    number('rays', 0, 1, 0.05, 0.6),
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed + 40 * settings.seed;
    const low = pick(settings.colors, 0), high = pick(settings.colors, 1), top = settings.colors[2] ?? high;
    const ray = lighter(low, 0.5);
    canvas.places.forEach(({ angle, height }, index) => {
      const light = curtainsAt(angle, height, own, settings);
      const trembling = 0.6 + 0.8 * noise(settings.seed * 1000 + canvas.numberOf(index), 2.5 * own);
      canvas.add(index, low, 0.75 * light.low);
      canvas.add(index, mix(high, top, height), 0.8 * light.high);
      canvas.add(index, ray, 0.8 * settings.rays * light.rays * trembling * light.low);
    });
  },
};

/** How bright both curtains and the rays are in a direction, 0 to 1. */
function curtainsAt(angle, height, own, settings) {
  const folds = usual => Math.max(1, Math.round(usual / settings.size));        // whole ones, or there would be a seam
  const wide = Math.sin(3 * angle + 0.55 * own + 1.5 * height);
  const narrow = Math.cos(7 * angle - 0.7 * own - height);
  const bend = 0.8 * wide + 0.42 * narrow;
  const low = crests(Math.cos(folds(4) * angle - 0.8 * own + bend), 3);
  const high = crests(Math.sin(folds(5) * angle + 0.6 * own - 0.7 * bend), 4);
  return {
    low: low * (0.35 + 0.65 * bell(height - 0.4, 0.3 * Math.SQRT1_2)),
    high: high * (0.3 + 0.7 * height),
    rays: crests(Math.cos(folds(13) * angle + 1.4 * own + 2 * bend), 6),
  };
}
