/* Again and again two lights race towards each other and meet in a golden
 * flash. Rings of gold spread from there, and sparks glimmer around it.
 */
import {
  Random, addTo, bell, blank, cycle, decay, distance, glow, mod, onSurface, placesOf, radiusAt, repeat, settle,
  somewhere, spot, wire,
} from '../helpers.js';
import { canvas, finish } from '../lib/light.js';

const defaults = {
  sky: [2, 1, 21],
  colour_1: [0, 155, 214],            // the two lights
  colour_2: [205, 5, 65],
  cycle_s: 6.4,                       // from one meeting of a pair to its next
};
const PAIRS = 4;                      // each a quarter of a round after the one before
const RACE_S = 2.65;                  // so long the lights race before they meet
const SPARKS = 11;
const HEAD = [115, 93, 65], FLASH = [255, 200, 104], SPARK = [205, 122, 34];
/** The rings after a meeting, the largest first. */
const RINGS = [[255, 126, 18], [255, 150, 36], [255, 174, 54]];

export default [
  { id: 'starforge', mood: 'party', defaults, colors: alongTheWire },
  { id: 'starforge_3d', mood: 'party', defaults, colors: roundTheTree },
];

// ------------------------------------------------------------------------- round the tree
function roundTheTree(time, settings) {
  const places = placesOf(settings), picture = blank(settings, settings.sky);
  for (const pair of pairs(PAIRS, time, settings)) {
    const meeting = meetingOf(pair);
    paintRace(picture, places, pair, meeting, settings);
    glow(picture, places, meeting.point, 1.8, FLASH, flash(pair));
    paintRings(picture, places, pair, meeting);
    paintSparks(picture, places, pair, meeting);
  }
  return settle(picture);
}
/** Where a pair meets, another place every time; `beside` gives a point so many
 * LED spacings to the side of it, and above. */
function meetingOf({ number, round }) {
  const { angle, z, point } = somewhere(Random(9100 + PAIRS * round + number), 0.05, 0.85);
  const radius = Math.max(radiusAt(z), 1.5);
  return { point, beside: (aside, above = 0) => onSurface(angle + aside / radius, z + above) };
}
function paintRace(picture, places, pair, { beside }, { colour_1: left, colour_2: right }) {
  const { apart, strength } = racing(pair);
  for (const [side, colour] of [[-1, left], [1, right]]) {
    const way = 0.6 * apart;
    for (let k = 0; k < 8; k++) glow(picture, places, beside(side * (way + 0.9 * k)), 0.8, colour, strength * tail(k));
    glow(picture, places, beside(side * way), 0.7, HEAD, strength);
  }
}
function paintRings(picture, places, pair, { point }) {
  const strength = ringLight(pair);
  if (strength < 0.003) return;
  places.forEach((place, index) => {
    const away = distance(place, point);
    RINGS.forEach((colour, k) => {
      const radius = (11 - 2.5 * k) * opened(pair);
      addTo(picture[index], colour, strength * bell(away - radius, 1 - 0.15 * k));
    });
  });
}
function paintSparks(picture, places, pair, { beside }) {
  for (let k = 0; k < SPARKS; k++) {
    const aside = 9 * Math.sin(17 * k + 3 * pair.number + pair.round);
    const above = 6 * Math.sin(11 * k + pair.number + 2 * pair.round);
    glow(picture, places, beside(aside, above), 0.6, SPARK, sparkLight(k, pair));
  }
}

// ------------------------------------------- the first version: the same along the wire
function alongTheWire(time, settings) {
  const { step, size, length } = wire(settings), picture = canvas(size, settings.sky);
  const count = Math.max(1, Math.round(length / 50));               // a pair on every 50 steps of wire
  for (const pair of pairs(count, time, settings)) {
    const meeting = length / count * pair.number + 24 + 6 * Math.sin(2.4 * pair.round + 1.7 * pair.number);
    const paint = (aside, width, colour, strength) => spot(picture, step, meeting + aside, width, colour, strength);
    const { apart, strength } = racing(pair);
    for (const [side, colour] of [[-1, settings.colour_1], [1, settings.colour_2]]) {
      for (let k = 0; k < 11; k++) paint(side * (apart + k), 1.15, colour, strength * tail(k));
      paint(side * apart, 0.85, HEAD, strength);
    }
    paint(0, 2.1, FLASH, flash(pair));
    for (const side of [-1, 1]) {
      RINGS.forEach((colour, k) => paint(side * (28 - 7 * k) * opened(pair), 1.22 - 0.2 * k, colour, ringLight(pair)));
    }
    for (let k = 0; k < SPARKS; k++) {
      paint(22 * Math.sin(17 * k + 3 * pair.number + pair.round), 0.61, SPARK, sparkLight(k, pair));
    }
  }
  return repeat(settings, finish(picture));
}

// ------------------------------------------------------------------ the course of one meeting
/** The pairs, each at another point of its round. `since` is how many seconds ago they met, below 0 before. */
const pairs = (count, time, { cycle_s: lasts }) => Array.from({ length: count }, (_, number) => {
  const { round, age } = cycle(time, lasts, number * lasts / count + 2.5);
  return { number, round, age, since: age - RACE_S };
});
/** How far the two lights are from the meeting, faster and faster, and how bright: they go out in the flash. */
function racing({ age, since }) {
  const left = Math.max(0, -since);
  return { apart: 13 * left - 1.65 * left ** 2, strength: Math.max(0, Math.min(1, age / 0.55, 1 - since / 0.22)) };
}
/** How bright the k-th light of a tail is. */
const tail = k => 0.49 * decay(k, 3.5);
/** It strikes just before they touch. */
const flash = ({ since }) => (since > -0.28 ? bell(since, 0.21) : 0);
/** How far the rings have opened, 0 to 1: quickly at first, then slower and slower. */
const opened = ({ since }) => 1 - decay(since, 1 / 1.35);
const ringLight = ({ since }) => (since < 0 ? 0 : Math.min(1, since / 0.19) * Math.max(0, 1 - since / 2.3) ** 1.25);
/** The k-th spark comes up for two thirds of a second, each at a moment of its own. */
function sparkLight(k, { number, since }) {
  const share = (since - 0.35 - mod(0.691 * k + 0.22 * number, 2.55)) / 0.67;
  return share > 0 && share < 1 ? Math.sin(Math.PI * share) ** 2 : 0;
}
