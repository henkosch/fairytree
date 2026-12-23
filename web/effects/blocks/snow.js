/* Flakes sink, sway, settle on the branches and melt. Upwards they are
 * lanterns, bubbles or embers: more alike, and lit until they go out.
 */
import { Random, TAU, ZTOP, allLeds, noise, radiusAt, recent, rise, soft, turnBy, wide } from '../helpers.js';
import { onAllStrings } from './canvas.js';
import { amount, colors, direction, often, size, speed } from './settings.js';

export default {
  id: 'snow', blend: 'cover', strength: 1,
  settings: [
    colors('#e1e8ff', '#6e96ff'),
    speed(),
    size(),
    amount(),
    direction('down', 'up'),
  ],
  paint(time, settings, canvas) {
    const own = time * settings.speed, flight = settings.direction === 'up' ? RISING : FALLING;
    const lasts = TOP / SLOWEST + flight.melts_s, every = pause(lasts, settings);
    const width = wide(soft(0.85 * settings.size ** 0.8, 3 * settings.speed));
    const breeze = 1.8 * (noise(settings.seed + 1, 0.11 * own) - 0.5);
    for (const number of recent(own, every, lasts)) {
      const chance = Random(settings.seed * 1013 + number), born = (number + 0.9 * chance.random()) * every;
      // It comes in thicker and thinner spells.
      const spell = flight.many + 0.9 * noise(settings.seed + 2, 0.07 * born);
      if (own < born || chance.random() > spell) continue;
      const flake = flakeAt(own - born, chance, breeze, flight, settings);
      if (!flake) continue;
      const twinkle = 0.75 + 0.25 * noise(settings.seed * 100 + number, 2 * time);
      paintFlake(canvas, flake, width, 3 * settings.size ** 1.5 * flake.light * twinkle);
    }
  },
};

const TOP = ZTOP + 2;                 // where they come from
const PACE = 2.4, SLOWEST = 0.65 * PACE;                     // LED spacings a second, at speed 1
/** All layers of snow together have so many flakes, or a recipe full of them would be too slow. */
const MOST_FLAKES = 180;
/** Fewer flakes if they are large, or the LEDs few, or it would be all snow. */
function pause(lasts, { size: large, amount: many, alike }) {
  const wanted = 0.5 * Math.max(1, large) / often(many) / Math.min(1, allLeds.length / 250);
  return Math.max(wanted, lasts * alike / MOST_FLAKES);
}

// ------------------------------------------------------------------- where a flake is just now
/** Both ways to fly. `many`: how often one comes at the quietest time. A flake that is `near` (0 to 1) is
 * bright and fast. It flies so far as `way` says, for a branch at height `end`. */
const FALLING = {
  many: 0.35, melts_s: 6,
  near: lot => lot ** 1.5,
  light: near => 0.4 + 0.8 * near,
  way: end => TOP - end,
  heightAfter: flown => TOP - flown,
  // The last bit goes straight down onto the branch.
  sways: untilEnd => rise(untilEnd, 0, 1.5),
};
const RISING = {
  many: 0.7, melts_s: 2,
  near: lot => 0.4 + 0.3 * lot,
  light: () => 1,
  way: end => 0.5 * (ZTOP + end) + 2,
  heightAfter: flown => flown - 2,
  sways: () => 1,
};
/** A flake so long after it was born: { angle, z, light, colour }, or null when it has melted. */
function flakeAt(age, chance, breeze, flight, { colors: list }) {
  const near = flight.near(chance.random()), pace = PACE * (0.65 + 0.7 * near);
  const end = ZTOP * (1 - Math.sqrt(chance.uniform(0.02, 0.98))), start = chance.uniform(0, TAU);
  const swing = chance.uniform(0.7, 1.2), swings = chance.uniform(0, TAU);
  const colour = chance.choice(list), lands = flight.way(end) / pace, flown = Math.min(age, lands);
  const melted = (age - flown) / flight.melts_s;
  if (melted > 1) return null;
  const z = flight.heightAfter(pace * flown), aside = 0.8 * Math.sin(swing * flown + swings) + breeze;
  return {
    angle: start + flight.sways(lands - flown) * aside / roundAt(z), z, colour,
    light: flight.light(near) * (1 - melted) ** 1.6 * rise(flown, 0, 0.8),
  };
}
const roundAt = z => Math.max(radiusAt(z), 1.5);

/** A flake shares the same light among the bulbs nearest to it, on the surface or deep inside, so it
 * glides from one to the next instead of blinking. */
function paintFlake(canvas, { angle, z, colour }, width, light) {
  const reach = 3 * width, round = roundAt(z);
  function nearness(place) {
    const aside = turnBy(place.angle, angle) * round, away2 = (place.z - z) ** 2 + aside * aside;
    return away2 < reach * reach ? Math.exp(-0.5 * away2 / (width * width)) - 0.011 : 0;
  }
  let all = 0;
  onAllStrings(z - reach, z + reach, place => {
    all += nearness(place);
  });
  const plenty = Math.max(1, allLeds.length / 400);          // among many LEDs a flake has more to share
  canvas.between(z - reach, z + reach, (place, index) => {
    const near = nearness(place);
    if (near > 0) canvas.add(index, colour, light * plenty * near / (all + 0.35));
  });
}
