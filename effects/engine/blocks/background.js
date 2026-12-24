/* Clouds of colour that wander slowly and slide into one another. Bright
 * everywhere they would flatten the picture, so usually there are dark places.
 */
import { between, clamp, fbm3, noise, noise3, rise, turned, uneven } from '../../helpers.js';
import { colors, number, size, speed } from './settings.js';

export default {
  id: 'background', blend: 'add', strength: 0.35,
  settings: [
    colors('#0a2a8c', '#006e78', '#3c1496'),
    speed(),
    size(),
    number('contrast', 0, 1, 0.05, 0.8),
  ],
  paint(time, settings, canvas) {
    const { contrast, seed } = settings;
    const layerTime = time * settings.speed, drift = uneven(layerTime, seed);
    const turn = 3 * noise(seed + 1, 0.06 * drift), aside = 4 * noise(seed + 2, 0.07 * drift);
    const fine = 0.2 / Math.hypot(settings.size, 0.3 * settings.speed);      // the faster, the larger the clouds
    canvas.places.forEach((place, index) => {
      const { x, y, z } = turned(place, -turn);
      const cloud = { x: fine * x + aside, y: fine * y, z: 0.85 * fine * z };
      const breath = canvas.breath(index, layerTime, seed, 0.7 - 0.3 * contrast);
      const light = clamp(1 - contrast * (1 - brightness(cloud, drift, seed)), 0, 1);
      canvas.add(index, colourAt(cloud, drift, settings), light * breath);
    });
  },
};

/** Clouds that climb: 0 between them, 1 inside. */
const brightness = ({ x, y, z }, drift, seed) => rise(fbm3(seed, x, y, z - 0.2 * drift), 0.36, 0.62);
/** The colours lie in larger clouds, which sink; and all go slowly round the list. */
function colourAt({ x, y, z }, drift, { colors: list, seed }) {
  const cloud = noise3(seed + 5, 0.7 * x, 0.7 * y, 0.7 * z + 0.05 * drift);
  return between(list, 1.6 * list.length * cloud + 0.04 * drift);
}
