/* Lights that stay where they are: lit windows, a single lamp. Each has a life
 * of its own, and may go dark for a while.
 */
import { allLeds, chanceOf, cycle, noise, rise } from '../../helpers.js';
import { colors, number, size, speed, turnOf } from './settings.js';
import { spread } from './spread.js';

export default {
  id: 'windows', blend: 'cover', strength: 1,
  settings: [
    colors('#ff6e14', '#ff960f'),
    speed(),
    size(),
    number('count', 1, 30, 1, 9),
    number('flicker', 0, 1, 0.05, 0.6),
    number('asleep', 0, 0.9, 0.05, 0.3),                     // the share of the time that each is dark
  ],
  paint(time, settings, canvas) {
    // On a few LEDs fewer of them, or it would be all windows.
    const count = Math.max(1, Math.min(settings.count, Math.round(allLeds.length / 6)));
    spread(settings.seed, count).forEach((point, window) => {
      const own = settings.seed * 1000 + 37 * window;
      const light = litAt(own, time, settings) * candleAt(own, time, settings);
      const colour = turnOf(settings.colors, window, count, time * settings.speed);
      canvas.glow(point, 0.85 * settings.size, colour, 1.1 * light);
      canvas.glow(point, 2 * settings.size, colour, 0.14 * light);
    });
  },
};

/** Whether somebody is awake there, 0 to 1. */
function litAt(own, time, { asleep, speed: fast }) {
  if (!asleep) return 1;
  const evening = 16 + 18 * chanceOf(own + 1), { share } = cycle(time * fast / evening + chanceOf(own + 2), 1);
  const age = share * evening, bedtime = (1 - asleep) * evening;
  return rise(age, 0, 0.7 * fast) * (1 - rise(age, bedtime - 1.2 * fast, bedtime));
}
/** The light behind the window is restless. */
const candleAt = (own, time, { flicker }) =>
  1 - 0.95 * flicker * (0.6 * noise(own + 5, 1.3 * time) + 0.4 * noise(own + 6, 3 * time));
