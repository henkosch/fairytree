/* Sharp little glints, here and there and never in step; gathered, they come
 * in drifting clouds of dust.
 */
import { Random, blink, chanceOf, fbm3, rise } from '../../helpers.js';
import { amount, colors, number, often, speed } from './settings.js';

export default {
  id: 'sparkle', blend: 'add', strength: 1,
  settings: [
    colors('#ffdca5'),
    speed(),
    amount(),
    number('gather', 0, 1, 0.05, 0.3),
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed, { gather } = settings;
    canvas.places.forEach((place, index) => {
      const bulb = settings.seed * 1000 + canvas.numberOf(index) * 5, light = glintsOf(bulb, own, settings);
      if (light < 0.004) return;
      const inDust = gather > 0 ? 1 - gather * (1 - dustAt(place, own, settings)) : 1;
      canvas.add(index, Random(bulb + 3).choice(settings.colors), light * inDust * (1 + 0.4 * gather));
    });
  },
};

const EVERY = 2.4;                    // seconds from one chance to glint to the next, at speed 1
/** The glints of one bulb just now, some of them double. */
function glintsOf(bulb, own, { amount: many, speed: fast }) {
  const share = Math.min(0.7, 0.22 * often(many));           // of the chances that are taken
  // However fast they come, one glint takes several frames, or it would only tremble.
  const up = 0.11 * fast, down = Math.max(0.28, 0.26 * fast);
  const turns = own / EVERY + chanceOf(bulb + 7), latest = Math.floor(turns);
  let light = 0;
  for (let turn = latest - 1; turn <= latest; turn++) {
    if (chanceOf(bulb * 31 + turn) > share) continue;
    const age = (turns - turn - 0.8 * chanceOf(bulb * 37 + turn)) * EVERY, isDouble = chanceOf(bulb * 41 + turn) < 0.3;
    const again = isDouble ? 0.6 * blink(age - up - 1.6 * down, up, down) : 0;
    light += (0.4 + 0.6 * chanceOf(bulb * 43 + turn)) * (blink(age, up, down) + again);
  }
  return light;
}
/** The clouds of dust, 0 to 1, which sink and sway. */
function dustAt({ x, y, z }, own, { seed }) {
  return rise(fbm3(seed, 0.24 * x + 0.3 * Math.sin(0.3 * own), 0.24 * y, 0.18 * z + 0.22 * own), 0.5, 0.62);
}
