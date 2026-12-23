/* A fairy spirals up the tree and trails glitter. At the top she lights the star:
 * a golden ring runs down and gold dust falls. Then she spirals down again.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blank, clamp, cycle, decay, glow, mod, noise, onSurface, onTrunk, placesOf, ramp,
  rise, settle, trail,
} from '../helpers.js';

export default {
  id: 'fairy',
  mood: 'calm',
  defaults: {
    climb_s: 18,                      // up and down again
    turns: 4.5,                       // round the tree on the way up
    core: [255, 235, 170],            // the fairy herself
    gold: [255, 160, 30], rose: [255, 40, 140], violet: [120, 30, 255],  // her glitter, as it fades
    trail_s: 2.2,
    dust: 30,                         // so many grains fall from the star
    seed: 77,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    paintGlitter(picture, places, time, settings);
    glow(picture, places, fairy(time, settings), 0.8, settings.core, 1.2);
    const { round, age } = cycle(time, settings.climb_s), since = age - settings.climb_s / 2;
    if (since >= 0 && since < STAR_S) paintStar(picture, places, round, since, time, settings);
    return settle(picture);
  },
};

/** Where she is at a moment: round and round, up and down, and she wavers. */
function fairy(time, { climb_s, turns }) {
  const { share } = cycle(time, climb_s), way = TAU * share;
  const z = (ZTOP + 0.5) * (0.5 - 0.5 * Math.cos(way)) + 0.8 * Math.sin(9 * way);
  return onSurface(2 * turns * way + 0.4 * Math.sin(3 * way), clamp(z, 0, ZTOP + 1), 0.4);
}

/** Forty grains a second. Each stays where she dropped it, twinkles and fades there. */
function paintGlitter(picture, places, time, settings) {
  const fading = [[0, settings.gold], [0.5, settings.rose], [1, settings.violet]];
  for (const { number, born, age } of trail(time, 0.025, settings.trail_s)) {
    const share = age / settings.trail_s, twinkle = noise(settings.seed + mod(number, 1000), 4 * time);
    const strength = 0.375 * rise(age, 0, 0.1) * (1 - share) ** 2 * twinkle;
    glow(picture, places, fairy(born, settings), 0.75, ramp(fading, share), strength);
  }
}

const STAR_S = 4;
/** What happens when she has reached the top: a flash there, a ring that runs down, and dust that falls. */
function paintStar(picture, places, round, since, time, settings) {
  const top = ZTOP + 1, fade = (1 - since / STAR_S) ** 2;
  glow(picture, places, onTrunk(top), 2.2, [255, 230, 160], 2 * decay(since, 1 / 1.5));

  const ring = top - 9 * since;
  places.forEach(({ z }, index) => addTo(picture[index], settings.gold, 0.8 * fade * bell(z - ring, 1.2)));

  const chance = Random(settings.seed * 31 + round);
  for (let grain = 0; grain < settings.dust; grain++) {
    const angle = chance.uniform(0, TAU) + 0.25 * since, z = top - chance.uniform(2.5, 6) * since;
    const twinkle = noise(settings.seed + 500 + grain, 6 * time);
    if (z > 0) glow(picture, places, onSurface(angle, z, 0.2), 0.6, settings.gold, fade * twinkle);
  }
}
