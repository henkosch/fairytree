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
    if (hidingPlaces().length) {
      for (let number = 0; number < elfCount(settings); number++) {
        const elf = elfAt(number, time, settings);
        paintEyes(picture, elf, settings);
        paintRun(picture, places, elf.before, elf.here, elf.age + elf.lasts - elf.leaves, settings);
        paintRun(picture, places, elf.here, elf.next, elf.age - elf.leaves, settings);
      }
    }
    return settle(picture);
  },
};

function branch(number, time, { fir, moss, seed }) {
  const flicker = 0.25 + 0.75 * noise(seed + number, 0.9 * time);
  return shade(mix(fir, moss, chanceOf(number * 3 + seed)), flicker);
}

// ----------------------------------------------------------------------------- the elves
/** On a small tree there is no room for all of them. */
const elfCount = ({ elves }) => Math.min(elves, Math.ceil(allLeds.length / 15));

/** What an elf does just now. It stays, runs, stays, runs: `round` counts the hiding places, `age` is
 * how long it has been in this one, and it `leaves` for the next after so many seconds. Each elf has
 * a rhythm of its own: one round `lasts` a little longer than another's. */
function elfAt(number, time, { stay_s, run_s, seed }) {
  const lasts = stay_s + run_s + 2 * chanceOf(seed + number);
  const { round, age } = cycle(time, lasts, lasts * chanceOf(seed * 3 + number));
  const hidingPlace = k => Random(seed * 97 + number * 1009 + k).choice(hidingPlaces());
  return {
    number, round, age, lasts, stays: lasts - run_s, leaves: lasts - run_s - 0.1,
    before: hidingPlace(round - 1), here: hidingPlace(round), next: hidingPlace(round + 1),
  };
}

const EYES = [[255, 150, 20], [90, 255, 50], [255, 95, 10], [120, 200, 255]];
/** Two bulbs open, blink twice, and close again. */
function paintEyes(picture, { number, round, age, stays, here }, settings) {
  const open = comeAndGo(age, stays, 0.35, 0.3) * blinking(age, Random(settings.seed * 5 + number * 100 + round));
  if (open <= 0) return;
  const colour = Random(settings.seed + 13 * number).choice(EYES);
  for (const led of here) {
    const index = led - bulbId(settings, 0);                 // an eye may be on another string
    if (picture[index]) tintTo(picture[index], colour, open);
  }
}
/** 1 while the eyes are open, nearly 0 in the middle of a blink. Every second elf blinks twice in a row. */
function blinking(age, chance) {
  const first = chance.uniform(1, 2.2), pause = chance.random() < 0.5 ? 0.45 : chance.uniform(1.2, 2.2);
  const lid = at => 0.03 + 0.97 * rise(Math.abs(age - at), 0, 0.17);
  return lid(first) * lid(first + pause);
}

const STEPS = 36, HOPS = 3;
/** An elf runs over the branches from one hiding place to another, in little hops. It
 * set out `since` seconds ago, and the sparks it leaves behind fade where they are. */
function paintRun(picture, places, [from], [to], since, { run_s, spark }) {
  const start = allLeds[from], end = allLeds[to], aside = turnBy(end.angle, start.angle);
  for (const { number, age } of trail(since, run_s / STEPS, 1.2)) {
    if (number < 0 || number > STEPS) continue;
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
