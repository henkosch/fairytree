/* Rings of light open from points of the tree, like drops falling on water,
 * slow down as they grow, and fade.
 */
import { Random, bell, distance, recent, rise, soft, somewhere } from '../helpers.js';
import { amount, colors, number, often, size, speed } from './settings.js';

export default {
  id: 'rings', blend: 'add', strength: 0.9,
  settings: [
    colors('#1478ff', '#a03cff', '#00d2a0'),
    speed(),
    size(),
    amount(),
    number('rims', 1, 3, 1, 1),                              // one ring inside the other
    number('fill', 0, 1, 0.05, 0.3),                         // the glow inside
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed, every = pause(settings);
    for (const drop of recent(own, every, LASTS)) {
      const chance = Random(settings.seed * 1013 + drop), age = own - (drop + 0.9 * chance.random()) * every;
      if (age >= 0 && age <= LASTS) paintRing(canvas, chance, age, own, settings);
    }
  },
};

const LASTS = 3.4;                    // seconds, at speed 1
/** From one drop to the next: the larger the rings, the fewer. */
const pause = ({ size: large, amount: many, speed: fast }) =>
  Math.max(0.9 * large ** 1.3 / often(many), 0.2 * (1 + large) * fast);

function paintRing(canvas, chance, age, own, { colors: list, size: large, speed: fast, rims, fill, seed }) {
  const { z, point } = somewhere(chance, 0.01, 0.95), colour = chance.choice(list);
  const left = 1 - age / LASTS, widest = 8 * large * chance.uniform(0.6, 1.3), radius = widest * (1 - left ** 2.5);
  const pace = 2.5 * widest * left ** 1.5 / LASTS * fast, width = soft(0.9 * large ** 0.4, pace);
  const strength = left ** 1.5 * rise(age, 0, 0.2 * fast);
  const reach = radius + 3 * width;
  canvas.between(z - reach, z + reach, (place, index) => {
    const away = distance(place, point);
    const inside = fill * (0.4 + 0.6 * away / Math.max(radius, 1)) * (1 - rise(away, radius - width, radius + width));
    const light = inside + rimsAt(away, radius, width, rims) - 0.012;                  // so that it ends at nothing
    if (light > 0) canvas.add(index, colour, light * strength * canvas.breath(index, own, seed, 0.35));
  });
}
/** The outer rim, and inside it fainter ones that follow. */
function rimsAt(away, radius, width, rims) {
  let light = 0;
  for (let rim = 0; rim < rims; rim++) {
    const own = radius - 2.6 * width * rim;
    light += 0.6 ** rim * rise(own, -width, width) * bell(away - own, width);
  }
  return light;
}
