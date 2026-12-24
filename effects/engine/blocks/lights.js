/* Lights wandering over the tree, or climbing round it, each dropping a trail
 * of glitter. The grains stay where they were dropped, twinkle and fade there;
 * a tail moving along with its light would pass the bulbs like beads.
 */
import { TAU, ZTOP, chanceOf, lighter, mix, mod, noise, onSurface, rise, soft, trail, uneven } from '../../helpers.js';
import { colors, direction, number, size, speed, turnOf } from './settings.js';

export default {
  id: 'lights', blend: 'cover', strength: 1,
  settings: [
    colors('#ffa01e', '#ff288c'),
    speed(),
    size(),
    number('count', 1, 12, 1, 3),
    number('tail', 0, 4, 0.1, 2),                            // so many seconds long, at speed 1
    direction('wander', 'up', 'down', 'around'),
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed, pace = PACE[settings.direction] * settings.speed;
    for (let which = 0; which < settings.count; which++) {
      const light = {
        which,
        colour: turnOf(settings.colors, which, settings.count, own),
        next: turnOf(settings.colors, which + 1, settings.count, own),                 // the tail fades into it
        wayAt: moment => WAYS[settings.direction](which, uneven(moment, settings.seed * 10 + which), settings),
      };
      paintTail(canvas, light, pace, time, settings);
      const { point, strength } = light.wayAt(own);
      canvas.glow(point, soft(0.85 * settings.size, pace), lighter(light.colour, 0.25), 1.15 * strength);
    }
  },
};

/** About how fast they go, in LED spacings a second. */
const PACE = { wander: 6, up: 10, down: 10, around: 10 };

const GRAIN_S = 0.075;                // from one grain to the next
/** All layers of lights together have so many, or a recipe full of them would be too slow. */
const MOST_GRAINS = 220;
function paintTail(canvas, { which, colour, next, wayAt }, pace, time, settings) {
  const { count, tail, alike, seed } = settings, large = settings.size ** 0.7;
  // Large grains need not be so close.
  const every = Math.max(GRAIN_S * Math.max(1, large), count * tail * alike / MOST_GRAINS);
  const width = soft(0.75 * large, 0.6 * pace);
  for (const { number: grain, born, age } of trail(time * settings.speed, every, tail)) {
    const share = age / Math.max(tail, 0.01), { point, strength } = wayAt(born);
    const twinkle = noise(seed + mod(grain, 1000) + 1000 * which, 3.5 * time);
    const fade = rise(age, 0, 0.1 * settings.speed) * (1 - share) ** 2;
    // The fewer grains, the brighter each.
    canvas.glow(point, width, mix(colour, next, share), 0.55 * every / GRAIN_S * strength * fade * twinkle);
  }
}

// ---------------------------------------------------------------------------- where they go
const LAP_S = 14;
/** What is a light's own: a number for its chance, a lot of 0 to 1, and which way round it goes. */
function ownOf(light, { seed }) {
  const line = seed * 100 + light;
  return { line, lot: chanceOf(line * 7), way: light % 2 ? -1 : 1 };
}
/** How many laps it has made. They start at different points, and no two are equally fast. */
const lapsMade = (light, lot, own, { count }) => own / LAP_S * (0.8 + 0.4 * lot) + (light + 0.6 * lot) / count;
/** For each direction where a light is at a moment, and how strong. */
const WAYS = {
  wander(light, own, settings) {
    const { line, lot, way } = ownOf(light, settings);
    const angle = TAU * lot + 0.35 * way * own + 4 * noise(line + 50, 0.13 * own);
    const height = 0.04 + 0.9 * noise(line, 0.17 * own + 50 * lot);
    return { point: onSurface(angle, ZTOP * height, 0.2), strength: 1 };
  },
  around(light, own, settings) {
    const { lot, way } = ownOf(light, settings), laps = lapsMade(light, lot, own, settings);
    const level = mod(0.618 * light + lot, 1);               // the golden ratio spreads them over the height
    const height = 0.08 + 0.78 * level + 0.07 * Math.sin(0.7 * own + 9 * lot);
    return { point: onSurface(TAU * 2 * laps * way, ZTOP * height), strength: 1 };
  },
  up: (light, own, settings) => climbing(light, own, settings, lap => lap),
  down: (light, own, settings) => climbing(light, own, settings, lap => 1 - lap),
};
/** Round and round from one end of the tree to the other; it comes and goes at the ends. */
function climbing(light, own, settings, heightAt) {
  const { lot } = ownOf(light, settings), lap = mod(lapsMade(light, lot, own, settings), 1), height = heightAt(lap);
  const point = onSurface(TAU * (3.5 * height + lot), ZTOP * height + 0.6 * Math.sin(1.3 * own + 9 * lot), 0.2);
  return { point, strength: rise(lap, 0, 0.05) * rise(1 - lap, 0, 0.05) };
}
