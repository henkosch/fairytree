/* Comets crash into the tree: one streaks in from above and strikes with a double
 * flash. A ring of fire spreads from there and leaves glittering embers.
 */
import {
  Random, addTo, bell, blank, blink, decay, distance, glints, glow, happenings, onSurface, ownSeed, placesOf, rise,
  settle,
} from '../helpers.js';

export default {
  id: 'comets_impact',
  mood: 'party',
  flashes: true,
  defaults: {
    sky: [0, 0, 8], tail: [255, 110, 0], hot: [255, 230, 170],
    every_s: 3.5,                     // from one comet to the next
    speed_leds: 7,                    // the pace of the ring of fire
    seed: 191,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.sky);
    for (const comet of happenings(time, { every: settings.every_s, lasts: FALL_S + FIRE_S, seed: settings.seed })) {
      const since = comet.age - FALL_S;                      // the impact; below 0: it is still falling
      if (since < 0) paintComet(picture, places, comet, 1 + since / FALL_S, settings);
      else paintImpact(picture, places, comet, since, time, settings);
    }
    return settle(picture);
  },
};

const FALL_S = 0.7, FIRE_S = 6;       // how long it falls, and how long the ring and the embers can be seen
/** It comes from the left or the right, high above the place where it strikes. `share` of its way is over. */
function paintComet(picture, places, { number, angle, point }, share, settings) {
  const chance = Random(settings.seed * 100 + number), side = chance.random() < 0.5 ? -1 : 1;
  const beside = side * chance.uniform(0.8, 1.4), above = chance.uniform(6, 10);
  const way = come => onSurface(angle + beside * (1 - come), point.z + above * (1 - come), 0.2);
  for (let k = 1; k <= 8; k++) {
    const behind = share - 0.05 * k;
    if (behind > 0) glow(picture, places, way(behind), 0.7, settings.tail, 0.7 * (1 - k / 9));
  }
  glow(picture, places, way(share), 0.8, settings.hot, 1.3);
}

/** There is one front: it bursts out, slows down to the pace of the ring, and never goes back. The
 * flash fills what is behind it and dims where it is; a ball of light that fades by itself would
 * look like the front stepping back. */
function paintImpact(picture, places, { point, size }, since, time, settings) {
  const pace = settings.speed_leds, front = 3 * (1 - decay(since, 0.07)) + pace * since;
  const flash = 1.6 * decay(since, 0.15) + 1.1 * blink(since - 0.13, 0.02, 0.08);
  places.forEach((place, index) => {
    const behind = front - distance(place, point);           // below 0: it is not here yet
    const flashed = flash * rise(behind, -1, 1);
    const passing = bell(behind, 1.1), ring = size * passing * decay(since, 2.2);
    // It takes over from the ring: beginning at once it would be a jump.
    const afterglow = 0.35 * size * decay(behind, 0.8 * pace) * (1 - passing) * decay(since, 2.5);
    addTo(picture[index], settings.tail, ring + afterglow);
    addTo(picture[index], settings.hot, 0.6 * ring + flashed);
    if (afterglow < 0.02) return;
    const glitter = glints(time, ownSeed(settings, index), 0.4, 0.5);
    addTo(picture[index], settings.hot, 2 * afterglow * glitter);
  });
}
