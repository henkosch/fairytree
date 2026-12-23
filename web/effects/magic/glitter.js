/* Gold glitter on a warm amber shimmer. In the first version clouds of gold dust
 * drift through it, and now and then a sheen of light sweeps across and sets a
 * whole band of it sparkling. In the second it is nearly dark, until a wave of
 * light spreads from a point and leaves the glitter behind it sparkling and warm.
 */
import {
  REACH, Random, TAU, ZTOP, addTo, bell, chanceOf, cycle, decay, distance, fbm3, glints, happenings, noise, placesOf,
  rise, settle, shade, tilted,
} from '../helpers.js';
import { fromMiddle, ownNumber } from '../lib/tree.js';

const GLITTER = {
  base: [22, 8, 0], gold: [255, 150, 15], glint: [255, 235, 180],
  sheen_s: 7,                         // from one sheen to the next
  seed: 83,
};
const WAVES = { ...GLITTER, every_s: 4.5, speed_leds: 7, wave_seed: 179 };
export default [
  { id: 'glitter', mood: 'party', defaults: GLITTER, colors: glitter },
  { id: 'glitter_wave', mood: 'party', defaults: WAVES, colors: glitterWave },
];

/** Every LED shimmers at its own pace, dark for longer than bright. */
function shimmer(own, time) {
  const pace = 0.4 + 0.6 * chanceOf(own + 1);
  return 0.2 + 1.1 * noise(own, pace * time) ** 2;
}
/** The amber ground with some gold dust on it, 0 to 1, and glints. */
function sparkling(shimmering, dust, glint, settings) {
  const colour = shade(settings.base, shimmering);
  addTo(colour, settings.gold, dust * shimmering);
  addTo(colour, settings.glint, glint);
  return colour;
}

// --------------------------------------------------------------------- dust and a sheen of light
function glitter(time, settings) {
  const sheen = sheenNow(time, settings);
  return settle(placesOf(settings).map((place, index) => {
    const own = ownNumber(settings, index), dust = cloud(place, time, settings);
    const inSheen = bell(fromMiddle(place, sheen.ahead) - sheen.front, 1.5);
    const glint = glints(time, own, 1.6, 0.25 + 0.5 * dust) + inSheen * glints(time, own + 3, 0.25, 0.6);
    return sparkling(shimmer(own, time), 0.75 * dust, glint, settings);
  }));
}
function cloud({ x, y, z }, time, { seed }) {
  return rise(fbm3(seed, 0.25 * x + 0.2 * Math.sin(0.3 * time), 0.25 * y, 0.18 * z + 0.25 * time), 0.55, 0.7);
}
/** Which way the sheen goes, and how far it is from the middle of the tree. It crosses in two and a half
 * seconds; then it is outside until the next one. */
function sheenNow(time, settings) {
  const { round, age } = cycle(time, settings.sheen_s), chance = Random(settings.seed * 5 + round);
  const ahead = tilted(chance.uniform(0.5, 1.2), chance.uniform(0, TAU)).n, reach = REACH + ZTOP / 2;
  return { ahead, front: -reach + 2 * reach * age / 2.5 };
}

// --------------------------------------------------------------------------- waves in the dark
function glitterWave(time, settings) {
  const waves = happenings(time, settings.every_s, settings.wave_seed, 7);
  return settle(placesOf(settings).map((place, index) => {
    const own = ownNumber(settings, index);
    let warm = 0, glint = glints(time, own, 2.5, 0.12);
    for (const { at, point, size } of waves) {
      const age = time - at, behind = settings.speed_leds * age - distance(place, point);     // below 0: not here yet
      glint += 0.8 * size * bell(behind, 1.1) * decay(age, 3);
      if (behind <= 0) continue;
      const since = behind / settings.speed_leds;
      warm += size * decay(since, 1);
      glint += glints(time, own + 11 * Math.round(10 * at), 0.15, 0.8 * decay(since, 0.9));
    }
    return sparkling(shimmer(own, time), 0.6 * warm, glint, settings);
  }));
}
