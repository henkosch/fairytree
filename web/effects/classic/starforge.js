/* Again and again two lights race towards each other and meet in a golden
 * flash. Rings of gold spread from there, and sparks glimmer around it.
 */
import {
  Random, addTo, bell, blank, clamp, cycle, decay, distance, glow, onSurface, placesOf, radiusAt, settle, somewhere,
} from '../helpers.js';

export const STARFORGE = {
  sky: [2, 1, 21],
  colour_1: [0, 155, 214],            // the two lights
  colour_2: [205, 5, 65],
  cycle_s: 6.4,                       // from one meeting of a pair to its next
};
export default {
  id: 'starforge_3d',
  mood: 'party',
  defaults: STARFORGE,
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.sky);
    for (const pair of pairsAt(4, time, settings)) {         // each a quarter of a round after the one before
      const meeting = meetingOf(pair);
      paintRace(picture, places, pair, meeting, settings);
      glow(picture, places, meeting.point, 1.8, FLASH, flash(pair.since));
      paintRings(picture, places, pair, meeting);
      paintSparks(picture, places, pair, meeting);
    }
    return settle(picture);
  },
};
/** The middle of a racing light, and the flash where two meet. */
export const HEAD = [115, 93, 65];
export const FLASH = [255, 200, 104];
export const SPARK = [205, 122, 34];
/** The rings after a meeting, the largest first. */
export const RINGS = [[255, 126, 18], [255, 150, 36], [255, 174, 54]];

// ------------------------------------------------------------------ the course of one meeting
const RACE_S = 2.65;                  // so long the lights race before they meet
/** The pairs, each at another point of its round. `age` is how many seconds ago they set out, `since`
 * how many seconds ago they met, below 0 before. Every meeting has a `chance` of its own. */
export function pairsAt(count, time, { cycle_s: lasts }) {
  return Array.from({ length: count }, (_, number) => {
    const { round, age } = cycle(time, lasts, number * lasts / count + 2.5);
    return { number, age, since: age - RACE_S, chance: Random(9100 + count * round + number) };
  });
}
/** How far the two lights are from the meeting, faster and faster, and how bright: they go out in the flash. */
export function racing({ age, since }) {
  const left = Math.max(0, -since);
  return { apart: 13 * left - 1.65 * left ** 2, strength: Math.min(1, age / 0.55) * clamp(1 - since / 0.22, 0, 1) };
}
/** How bright the k-th light of a tail is. */
export const tail = k => 0.49 * decay(k, 3.5);
/** It strikes just before they touch, at once. */
export const flash = since => (since > -0.28 ? bell(since, 0.21) : 0);
/** How far the rings have opened, 0 to 1: quickly at first, then slower and slower. */
export const opened = since => 1 - decay(since, 0.75);
export const ringLight = since => (since < 0 ? 0 : Math.min(1, since / 0.19) * Math.max(0, 1 - since / 2.3) ** 1.25);

/** The sparks of a meeting that glimmer just now: `aside` and `above` say where, -1 to 1, and `light` how bright. */
export function sparksOf({ since, chance }) {
  return Array.from({ length: 11 }, () => {
    const aside = chance.uniform(-1, 1), above = chance.uniform(-1, 1);
    const share = (since - chance.uniform(0.35, 2.9)) / 0.67;                          // of the life of the spark
    return { aside, above, light: share > 0 && share < 1 ? Math.sin(Math.PI * share) ** 2 : 0 };
  });
}

// ------------------------------------------------------------------------- round the tree
/** Where a pair meets, another place every time; `beside` gives a point so many
 * LED spacings to the side of it, and above. */
function meetingOf({ chance }) {
  const { angle, z, point } = somewhere(chance, 2, 21), radius = Math.max(radiusAt(z), 1.5);
  return { point, beside: (aside, above = 0) => onSurface(angle + aside / radius, z + above) };
}
function paintRace(picture, places, pair, { beside }, { colour_1: left, colour_2: right }) {
  const { apart, strength } = racing(pair), way = 0.6 * apart;
  for (const [side, colour] of [[-1, left], [1, right]]) {
    for (let k = 0; k < 8; k++) glow(picture, places, beside(side * (way + 0.9 * k)), 0.8, colour, strength * tail(k));
    glow(picture, places, beside(side * way), 0.7, HEAD, strength);
  }
}
function paintRings(picture, places, { since }, { point }) {
  const strength = ringLight(since);
  if (strength < 0.003) return;
  places.forEach((place, index) => {
    const away = distance(place, point);
    RINGS.forEach((colour, k) => {
      const radius = (11 - 2.5 * k) * opened(since);
      addTo(picture[index], colour, strength * bell(away - radius, 1 - 0.15 * k));
    });
  });
}
function paintSparks(picture, places, pair, { beside }) {
  for (const { aside, above, light } of sparksOf(pair)) {
    glow(picture, places, beside(9 * aside, 6 * above), 0.6, SPARK, light);
  }
}
