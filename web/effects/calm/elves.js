/* Elves in the branches: pairs of eyes open in the dark and blink, then a
 * spark scurries off, and they peep out somewhere else.
 */
import {
  Random, allLeds, bulbId, chanceOf, comeAndGo, cycle, decay, glow, mix, noise, onNewTree, onSurface, placesOf,
  radiusAt, rise, settle, shade, tintTo, trail, turnBy,
} from '../helpers.js';

export default {
  id: 'elves',
  mood: 'calm',
  defaults: {
    elves: 13,
    stay_s: 6.5,                      // so long an elf looks out of its hiding place, or a little longer
    run_s: 1.8,                       // its way to the next one
    moss: [44, 14, 0], fir: [0, 24, 7],                      // the branches are between them
    spark: [255, 150, 45],            // the elf while it runs
    seed: 1044,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((_, index) => branch(bulbId(settings, index), time, settings));
    for (const elf of elvesAt(time, settings)) {
      paintEyes(picture, elf, settings);
      for (const run of elf.runs) paintRun(picture, places, run, settings);
    }
    return settle(picture);
  },
};

function branch(number, time, { fir, moss, seed }) {
  const flicker = 0.25 + 0.75 * noise(seed + number, 0.9 * time);
  return shade(mix(fir, moss, chanceOf(number * 3 + seed)), flicker);
}

// ----------------------------------------------------------------------------- the elves
/** What each elf does just now. A small tree has no room for all of them, and a tiny one nowhere to hide. */
function elvesAt(time, settings) {
  if (!hidingPlaces().length) return [];
  const count = Math.min(settings.elves, Math.ceil(allLeds.length / 15));
  return Array.from({ length: count }, (_, number) => elfAt(number, time, settings));
}
/** An elf stays, runs, stays, runs, in a rhythm of its own. `place`: the two LEDs where it hides, and how far
 * its eyes are `open` there, 0 to 1. `runs`: the one that ended here, whose last sparks may still be seen, and the
 * one to the next place, with the seconds `since` it set out (below 0: not yet). */
function elfAt(number, time, { stay_s, run_s, seed }) {
  const lasts = stay_s + run_s + 2 * chanceOf(seed + number), stays = lasts - run_s;
  const { round, age } = cycle(time, lasts, lasts * chanceOf(seed * 3 + number));
  const hidingPlace = k => Random(seed * 97 + number * 1009 + k).choice(hidingPlaces());
  const place = hidingPlace(round), leaves = stays - 0.1;    // it is off before its eyes are quite shut
  return {
    place,
    eyes: Random(seed + 13 * number).choice(EYES),
    open: comeAndGo(age, stays, 0.35, 0.3) * blinking(age, Random(seed * 5 + number * 100 + round)),
    runs: [
      { from: hidingPlace(round - 1), to: place, since: age - leaves + lasts },
      { from: place, to: hidingPlace(round + 1), since: age - leaves },
    ],
  };
}

const EYES = [[255, 150, 20], [90, 255, 50], [255, 95, 10], [120, 200, 255]];
/** 1 while the eyes are open, nearly 0 in the middle of a blink. Every second elf blinks twice in a row. */
function blinking(age, chance) {
  const first = chance.uniform(1, 2.2), pause = chance.random() < 0.5 ? 0.45 : chance.uniform(1.2, 2.2);
  const lid = at => 0.03 + 0.97 * rise(Math.abs(age - at), 0, 0.17);
  return lid(first) * lid(first + pause);
}

/** Two bulbs, side by side. One of them may be on another string. */
function paintEyes(picture, { place, eyes, open }, settings) {
  for (const led of place) {
    const index = led - bulbId(settings, 0);
    if (picture[index]) tintTo(picture[index], eyes, open);
  }
}

const STEPS = 36, HOPS = 3;
/** An elf runs over the branches in little hops, and the sparks it leaves behind fade where they are. */
function paintRun(picture, places, { from, to, since }, { run_s, spark }) {
  const start = allLeds[from[0]], end = allLeds[to[0]], aside = turnBy(end.angle, start.angle);
  for (const { number, age } of trail(since, run_s / STEPS, 1.2)) {
    if (number > STEPS) continue;                            // it has arrived
    const share = rise(number, 0, STEPS), hop = 0.7 * Math.abs(Math.sin(HOPS * Math.PI * share));
    const point = onSurface(start.angle + aside * share, start.z + (end.z - start.z) * share + hop);
    glow(picture, places, point, 0.7, spark, 0.4 * rise(age, 0, 0.08) * decay(age, 0.22));
  }
}

// -------------------------------------------------------------------- where they can hide
let found = null;
onNewTree(() => {
  found = null;
});
/** Two LEDs side by side, seen from outside, make a pair of eyes: all such pairs, as numbers in
 * allLeds. Where there are too few of them, looser ones will do; on a tiny tree there may be none. */
function hidingPlaces() {
  found ??= findPairs();
  return found;
}
const ENOUGH = 12;
function findPairs() {
  for (let loose = 1; loose < 20; loose *= 1.4) {
    const pairs = pairsOfEyes(loose);
    if (pairs.length >= ENOUGH) return pairs;
  }
  return [];
}
/** Every pair with at most `loose` times the usual differences: at the same height, as far
 * outside, and one or two LED spacings from each other. */
function pairsOfEyes(loose) {
  const fromTrunk = allLeds.map(({ x, y }) => Math.hypot(x, y)), pairs = [];
  allLeds.forEach((led, one) => {
    const radius = radiusAt(led.z);
    if (fromTrunk[one] <= 0.75 * radius) return;             // too deep between the branches
    for (let other = one + 1; other < allLeds.length; other++) {
      if (Math.abs(led.z - allLeds[other].z) > 0.6 * loose) continue;
      if (Math.abs(fromTrunk[one] - fromTrunk[other]) >= 1.3 * loose) continue;
      const apart = Math.abs(turnBy(led.angle, allLeds[other].angle)) * radius;
      if (apart > 1.1 && apart < 2.4 * loose) pairs.push([one, other]);
    }
  });
  return pairs;
}
