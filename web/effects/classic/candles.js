/* Candles on an old-fashioned tree: lit one by one from the bottom up, they
 * flicker and sway, now and then in a draught. They burn down, and a new one is
 * lit elsewhere in the same part of the tree.
 */
import {
  Random, TAU, addTo, allLeds, bell, chanceOf, clamp, decay, distance, happenings, mix, noise, onNewTree, placesOf,
  recent, rgb, rise, strings, turnBy,
} from '../helpers.js';
import { canvas } from '../lib/light.js';
import { squareDistance } from '../lib/math.js';
import { likeFirst, spot, wire } from '../lib/wire.js';

const CANDLES = {
  count: 14,                          // for a string that holds half of the tree's LEDs; others get their share
  seed: 1903,
  bright: [255, 100, 18], deep: [255, 48, 0],                // a flame that stands tall, and one that ducks
  flicker: 1.3,                       // how restless they are
  lean_leds: 0.8,                     // how far they sway along the wire
  night: [0, 0, 0],
  glow: [38, 9, 0], glow_leds: 2.3,   // the branches around a flame catch its light
  light_every_s: 0.7,                 // in the beginning, from one match to the next
  burn_min_s: 35, burn_max_s: 120,    // how long a candle lasts
  out_s: 6,                           // so long it takes to go out
  gap_min_s: 2, gap_max_s: 9,         // until the next one is lit
  draft_min_s: 7, draft_max_s: 16,    // the calm between two draughts
  draft_s: 2.2,                       // how long one can be seen
  draft_speed: 2.6,                   // how fast it goes round the tree, as an angle a second
};
/** In a draughty room: a draught can be felt longer, and as often a gust passes through the tree. */
const DRAFTY = { ...CANDLES, draft_s: 9, speed_leds: 5, gust_seed: 151 };

/** Every string has candles of its own. */
const forString = (settings, number) => ({ ...settings, seed: settings.seed + 508 * (number - 1) });
export default [
  {
    id: 'candles', mood: 'calm', defaults: CANDLES, forString,
    colors: (time, settings) => candles(likeFirst(settings), time, settings),
  },
  {
    id: 'candles_3d', mood: 'calm', defaults: CANDLES, forString,
    colors: (time, settings) => candles(placesOf(settings), time, settings),
  },
  { id: 'candles_drafty', mood: 'calm', defaults: DRAFTY, forString, colors: inTheDraught },
];

/** Paints the LEDs at the `places`. */
function candles(places, time, settings) {
  const drafts = draftsAt(time, settings);
  const flames = candlesOn(settings)
    .map(candle => flameOf(candle, places, drafts, time, settings))
    .filter(({ strength }) => strength > 0);
  const picture = canvas(places.length, settings.night), { step } = wire(settings);
  paintBranches(picture, places, flames, settings);
  for (const flame of flames) paintFlame(picture, step, flame, time, settings);
  return picture.map(colour => {
    const strongest = Math.max(colour[0], colour[1], colour[2]);
    return candlelight(colour, strongest > 255 ? 255 / strongest : 1);
  });
}
/** Dim light holds no green or blue: the LEDs show their lowest steps of these as bright as a much
 * stronger red, so a dim glow would turn green or lilac, and flip as those steps come and go. */
function candlelight([red, green, blue], scale) {
  const strength = red * scale;
  return rgb(strength, green * scale * rise(strength, 20, 80), blue * scale * rise(strength, 80, 180));
}

// ------------------------------------------------------------------- the candles on the tree
const plans = new Map();
onNewTree(() => plans.clear());
/** The candles of a string, each with its first `spot`, the LEDs of its `area`, and the `lives` it
 * has had, up to the `current` one. Worked out once and kept. */
function candlesOn(settings) {
  const key = JSON.stringify(settings);
  if (!plans.has(key)) {
    if (plans.size > 100) plans.clear();
    plans.set(key, planned(settings));
  }
  return plans.get(key);
}
function planned(settings) {
  const places = likeFirst(settings), spots = scattered(places, settings);
  spots.sort((one, other) => places[one].z - places[other].z);             // lit from the bottom up
  const plan = spots.map((led, number) => ({ number, spot: led, area: [], lives: [], current: 0 }));
  const points = spots.map(led => places[led]);
  places.forEach((place, led) => plan[nearest(place, points)].area.push(led));
  return plan;
}
/** Spots far from each other. The next is always the farthest from all chosen before, give or take a little,
 * or they would hang too evenly. */
function scattered(places, { count, seed }) {
  const size = places.length, chance = Random(seed);
  // Each needs a few LEDs around it, or the string would be all flames.
  const wanted = clamp(Math.round(2 * count * size / allLeds.length), 1, Math.ceil(size / 8));
  const chosen = [chance.randrange(Math.floor(size / 6))], away = new Array(size).fill(Infinity);
  while (chosen.length < wanted) {
    const last = places[chosen.at(-1)];
    let best = 0, farthest = -1;
    places.forEach((place, led) => {
      away[led] = Math.min(away[led], squareDistance(place, last));        // from the nearest of those chosen
      const far = away[led] + 2 * chance.random();
      if (far > farthest) {
        farthest = far;
        best = led;
      }
    });
    chosen.push(best);
  }
  return chosen;
}
function nearest(place, points) {
  let best = 0;
  points.forEach((point, number) => {
    if (squareDistance(place, point) < squareDistance(place, points[best])) best = number;
  });
  return best;
}

// ------------------------------------------------------------------------ the life of a candle
/** The next life of a candle: which `led` it burns at, when it is `lit`, when it starts to go `out`, and
 * when the `next` one is lit in its place, somewhere else in its area. */
function newLife({ number: candle, spot: firstSpot, area, lives }, settings) {
  const number = lives.length, before = lives.at(-1), chance = Random(settings.seed * 1000 + candle * 97 + number);
  const led = before ? chance.choice(area) : firstSpot;
  const lit = before ? before.next : 0.4 + candle * settings.light_every_s;
  const shortest = settings.burn_min_s * (before ? 1 : 0.4);                 // the first ones go out at scattered times
  const out = lit + chance.uniform(shortest, settings.burn_max_s);
  const next = out + settings.out_s + chance.uniform(settings.gap_min_s, settings.gap_max_s);
  return { number, led, lit, out, next };
}
/** The life a candle is in, mostly still the `current` one. Each follows from the one before, so they are kept. */
function currentLife(candle, time, settings) {
  const { lives } = candle;
  function life(number) {
    if (number === lives.length) lives.push(newLife(candle, settings));
    return lives[number];
  }
  if (time < life(candle.current).lit) candle.current = 0;
  while (time >= life(candle.current).next) candle.current++;
  return life(candle.current);
}

// ---------------------------------------------------------------------------------- the flame
/** The flame of a candle just now: at which LED, how strong, 0 if there is none, and the `seed` of its own chance. */
function flameOf(candle, places, drafts, time, settings) {
  const life = currentLife(candle, time, settings), seed = settings.seed * 100 + candle.number * 31 + life.number;
  const age = time - life.lit, out = Math.max(0, (time - life.out) / settings.out_s);
  if (age < 0 || out >= 1) return { led: life.led, seed, strength: 0 };
  const draft = draftAt(places[life.led].angle, drafts, settings);
  const height = kindled(age) * (0.86 + settings.flicker * wavering(seed, out, draft, time));
  return { led: life.led, seed, strength: Math.max(0.05, height) * (1 - out) ** 1.6 };
}
/** The match flares, then the wick takes a moment to draw up. */
const kindled = age => 0.9 * Math.min(1, age / 1.2) + 0.5 * decay(age, 0.12);
/** How much higher or lower a flame stands: it breathes, wavers and shivers, never quite still. */
function wavering(seed, out, draft, time) {
  let wave = 0.2 * noise(seed, 0.8 * time) + 0.17 * noise(seed + 50, 3.1 * time) + 0.13 * noise(seed + 90, 7.7 * time);
  // Now and then it sputters, and it sputters hard as it goes out.
  const sputter = Math.max(0, (noise(seed + 210, 0.45 * time) - 0.78) / 0.22, out);
  wave -= sputter * 0.45 * noise(seed + 250, 11 * time);
  wave -= draft * (0.15 + 0.45 * noise(seed + 130, 13 * time));
  return wave - 0.25;
}
/** Pale gold when it burns tall, deep orange when it ducks; every candle is of a slightly different
 * wax. The flame sways, so the light slides between neighbouring LEDs. */
function paintFlame(picture, step, { led, seed, strength }, time, { deep, bright, lean_leds }) {
  const lean = lean_leds * (2 * noise(seed + 300, 1.7 * time) - 1);
  const heat = clamp((strength - 0.45) / 0.55, 0, 1) + 0.35 * (chanceOf(seed) - 0.5);
  const colour = mix(deep, bright, clamp(heat, 0, 1));
  spot(picture, step, led * step + lean, 0.6, colour, Math.min(1.1, strength), false);
  spot(picture, step, led * step + lean, 1.6, colour, 0.07 * strength, false);
}
/** The branches catch the light, so they flicker and darken with the flames. */
function paintBranches(picture, places, flames, { glow, glow_leds }) {
  const caught = new Array(places.length).fill(0);           // the light of all flames together
  for (const { led, strength } of flames) {
    const shine = shineAround(places, led, glow_leds);
    for (let index = 0; index < caught.length; index++) caught[index] += strength ** 2 * shine[index];
  }
  picture.forEach((colour, index) => addTo(colour, glow, caught[index]));
}
const shines = new Map();
onNewTree(() => shines.clear());
/** How much light of a flame at an LED reaches each of the others. Kept, for this takes longer than all the rest. */
function shineAround(places, led, glow_leds) {
  const key = [strings.indexOf(places), led, glow_leds].join();
  if (!shines.has(key)) {
    if (shines.size > 1000) shines.clear();
    shines.set(key, places.map(place => decay(distance(place, places[led]), glow_leds)));
  }
  return shines.get(key);
}

// --------------------------------------------------------------------- draughts and gusts
/** The draughts that may be felt now: how long ago each came in, and from which side. */
function draftsAt(time, { seed, draft_min_s, draft_max_s, draft_s, draft_speed }) {
  const late = 1 - draft_min_s / draft_max_s, travels = Math.PI / draft_speed;
  return recent(time, { every: draft_max_s, lasts: draft_s + travels, seed: seed * 131, late })
    .map(({ age, chance }) => ({ age, angle: chance.uniform(0, TAU) }));
}
/** How strong the draughts are at a side of the tree, 0 to 1. They travel round it both ways. */
function draftAt(angle, drafts, { draft_s, draft_speed }) {
  const strengths = drafts.map(draft => {
    const since = draft.age - Math.abs(turnBy(angle, draft.angle)) / draft_speed;
    return clamp(since / 0.3, 0, 1) * clamp(1 - since / draft_s, 0, 1) ** 1.5;
  });
  return Math.max(0, ...strengths);
}
/** Now and then a gust comes in somewhere and passes through the tree: the flames flare as it
 * arrives, bow and gutter as it goes by, then slowly stand up again. */
function inTheDraught(time, settings) {
  const gusts = happenings(time, { every: settings.draft_s, lasts: 9, seed: settings.gust_seed });
  const places = placesOf(settings);
  return candles(places, time, settings).map((colour, index) => {
    const strength = gusts.reduce((all, gust) => all * inGust(places[index], index, gust, time, settings), 1);
    return candlelight(colour, Math.min(Math.max(strength, 0.05), 255 / Math.max(colour[0], 1)));
  });
}
/** What a gust makes of the light at a place: 1 is as it was. It gets weaker on its way. */
function inGust(place, index, { number, age, point, size }, time, { speed_leds: speed }) {
  const away = distance(place, point), strength = size * decay(away, 22);
  const behind = speed * age - away;                         // below 0: it is not here yet
  if (behind < 0) return 1 + 0.3 * strength * bell(behind + 1, 0.8);
  const guttering = 0.6 + 0.5 * (noise(1000 * number + index, 14 * time) - 0.5);
  return 1 - strength * decay(behind / speed, 0.7) * guttering;
}
