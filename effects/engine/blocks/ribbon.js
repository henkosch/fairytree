/* Ribbons wound round the tree. They turn slowly, wind a little tighter and
 * looser, and a sheen runs along the silk.
 */
import { TAU, ZTOP, bell, mod, noise, soft, uneven } from '../../helpers.js';
import { colors, direction, number, speed, turnOf } from './settings.js';

export default {
  id: 'ribbon', blend: 'add', strength: 0.9,
  settings: [
    colors('#aa0a28', '#ffa01e'),
    speed(),
    number('count', 1, 4, 1, 2),
    number('turns', 0.5, 5, 0.5, 2),
    number('width', 0.15, 0.8, 0.05, 0.4),                   // as a share of the way from one ribbon to the next
    direction('up', 'down', 'sway'),
  ],
  paint(time, settings, canvas) {
    const { count, seed } = settings, layerTime = time * settings.speed, own = uneven(layerTime, seed);
    const turns = settings.turns * (1 + 0.16 * Math.sin(0.21 * own + seed)), turned = turnsMade(own, settings);
    const width = widthOf(settings);
    canvas.places.forEach(({ angle, z }, index) => {
      // 0 in the middle of the first ribbon, 1 in that of the second, and so on.
      const height = z / ZTOP, at = count * (turns * height - angle / TAU - turned), nearest = Math.round(at);
      for (let k = nearest - 1; k <= nearest + 1; k++) {
        // What it still has at 1.5 is taken off, so a ribbon is gone where the next one takes its place.
        const ribbon = mod(k, count), body = bell(at - k, width) - bell(1.5, width);
        if (body <= 0) continue;
        const sheen = noise(seed * 47 + ribbon, 5 * height - 0.8 * own) ** 2;
        const light = body * (0.35 + 1.1 * sheen) * canvas.breath(index, layerTime, seed, 0.35);
        canvas.add(index, turnOf(settings.colors, ribbon, count, own), light, body);
      }
    });
  },
};

function turnsMade(own, { direction: where, seed }) {
  if (where === 'sway') return 0.6 * noise(seed + 1, 0.12 * own) + 0.08 * Math.sin(0.6 * own);
  return where === 'up' ? 0.09 * own : -0.09 * own;
}
/** At most about 0.27 of the ribbons pass in a second, and none is narrower than
 * about a bulb, or it would come and go between them. */
function widthOf({ width, count, speed: pace, turns }) {
  return Math.max(soft(0.36 * width, 0.27 * count * pace), 0.55 * count * turns / ZTOP);
}
