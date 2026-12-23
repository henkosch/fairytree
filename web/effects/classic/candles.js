/* Candles on an old-fashioned tree: lit one by one from the bottom up, they
 * flicker and sway, now and then in a draught. They burn down, and a new one is
 * lit elsewhere in the same part of the tree.
 */
import {
  Random, TAU, addTo, allLeds, chanceOf, clamp, decay, distance, mix, noise, placesOf, recent, rgb, rise, turnBy,
} from '../helpers.js';
import { keep } from '../lib/keep.js';
import { canvas } from '../lib/light.js';
import { squareDistance } from '../lib/math.js';
import { scattered } from '../lib/scatter.js';
import { likeFirst, spot, wire } from '../lib/wire.js';

export const CANDLES = {
  count: 14,                          // for a string that holds half of the tree's LEDs; others get their share
  seed: 1903,
  bright: [255, 100, 18], deep: [255, 48, 0],                // a flame that stands tall, and one that ducks
  flicker: 1.3,                       // how restless they are
  lean_leds: 0.8,                     // how far they sway along the wire
  night: [0, 0, 0],
  halo: [38, 9, 0], halo_leds: 2.3,   // the branches around a flame catch its light
  light_every_s: 0.7,                 // in the beginning, from one match to the next
  burn_min_s: 35, burn_max_s: 120,    // how long a candle lasts
  out_s: 6,                           // so long it takes to go out
  gap_min_s: 2, gap_max_s: 9,         // until the next one is lit
  draft_min_s: 7, draft_max_s: 16,    // the calm between two draughts
  draft_s: 2.2,                       // how long one can be seen
  draft_speed: 2.6,                   // how fast it goes round the tree, as an angle a second
};
/** Every string has candles of its own. */
export const forString = (settings, number) => ({ ...settings, seed: settings.seed + 508 * (number - 1) });
export default [
  {
    id: 'candles', mood: 'calm', defaults: CANDLES, forString,
    colors: (time, settings) => candles(likeFirst(settings), time, settings),
  },
  {
    id: 'candles_3d', mood: 'calm', defaults: CANDLES, forString,
    colors: (time, settings) => candles(placesOf(settings), time, settings),
  },
];

/** Paints the LEDs at the `places`. Each candle burns down again and again: what is to be
 * seen of it is the flame of the life it is in. */
export function candles(places, time, settings) {
  const picture = canvas(places.length, settings.night), drafts = draftsAt(time, settings), { step } = wire(settings);
  const flames = [];
  for (const candle of candlesOn(settings)) {
    const life = lifeAt(time, candle, settings), draft = draftAt(places[life.led].angle, drafts, settings);
    const strength = flame(life, draft, time, settings);
    if (strength > 0) flames.push({ ...life, strength });
  }
  paintBranches(picture, places, flames, settings);
  for (const burning of flames) paintFlame(picture, step, burning, time, settings);
  return picture.map(colour => {
    const strongest = Math.max(colour[0], colour[1], colour[2]);
    return candlelight(colour, strongest > 255 ? 255 / strongest : 1);
  });
}
/** Dim light holds no green or blue: the LEDs show their lowest steps of these as bright as a much
 * stronger red, so a dim glow would turn green or lilac, and flip as those steps come and go. */
export function candlelight([red, green, blue], scale) {
  const strength = red * scale;
  return rgb(strength, green * scale * rise(strength, 20, 80), blue * scale * rise(strength, 80, 180));
}

// ----------------------------------------------------------------- the candles and their lives
/** The candles of a string, the lowest first: the LED where each `begins`, the `area` it burns in later,
 * and the `lives` it has had so far (lifeAt). */
const candlesOn = settings => keep(likeFirst(settings), `candles ${JSON.stringify(settings)}`, () => {
  const places = likeFirst(settings), size = places.length, chance = Random(settings.seed);
  // Each needs a few LEDs around it, or the string would be all flames.
  const count = clamp(Math.round(2 * settings.count * size / allLeds.length), 1, Math.ceil(size / 8));
  const first = chance.randrange(Math.floor(size / 6));
  const spots = scattered(places, count, first, away2 => away2 + 2 * chance.random());
  spots.sort((one, other) => places[one].z - places[other].z);
  const list = spots.map((led, number) => ({ number, begins: led, area: [], lives: [] }));
  places.forEach((place, led) => list[nearest(place, spots.map(at => places[at]))].area.push(led));
  return list;
});
const nearest = (place, points) => points.reduce(
  (best, point, k) => (squareDistance(place, point) < squareDistance(place, points[best]) ? k : best), 0);

/** The life a candle is in. When one begins depends on all before it, so they are worked out in turn, and kept. */
function lifeAt(time, candle, settings) {
  const { lives } = candle;
  while (!lives.length || time >= lives.at(-1).next) lives.push(lifeAfter(lives.at(-1), candle, settings));
  return lives.findLast(life => time >= life.lit) ?? lives[0];
}
/** At which LED it burns, when it is `lit`, when it starts to go `out`, and when the `next` one is lit in
 * its place. `own` is the seed of all chance of its flame. */
function lifeAfter(before, { number: candle, begins, area, lives }, settings) {
  const number = lives.length, chance = Random(settings.seed * 1000 + candle * 97 + number);
  // The first ones are lit one after the other, and go out at scattered times.
  const led = before ? chance.choice(area) : begins;
  const lit = before ? before.next : 0.4 + candle * settings.light_every_s;
  const out = lit + chance.uniform(settings.burn_min_s * (before ? 1 : 0.4), settings.burn_max_s);
  const next = out + settings.out_s + chance.uniform(settings.gap_min_s, settings.gap_max_s);
  return { own: settings.seed * 100 + candle * 31 + number, led, lit, out, next };
}

// ---------------------------------------------------------------------------------- the flame
/** How strong the flame of a life is: about 1 while it burns, 0 before and after. */
function flame({ own, lit, out }, draft, time, settings) {
  const age = time - lit, goneOut = clamp((time - out) / settings.out_s, 0, 1);
  if (age < 0 || goneOut === 1) return 0;
  // The match flares, then the wick takes a moment to draw up.
  const kindled = 0.9 * Math.min(1, age / 1.2) + 0.5 * decay(age, 0.12);
  const height = kindled * (0.86 + settings.flicker * wavering(own, goneOut, draft, time));
  return Math.max(0.05, height) * (1 - goneOut) ** 1.6;
}
/** How much higher or lower a flame stands: it breathes, wavers and shivers, never quite still. */
function wavering(own, goneOut, draft, time) {
  const breath = noise(own, 0.8 * time), waver = noise(own + 50, 3.1 * time), shiver = noise(own + 90, 7.7 * time);
  // Now and then it sputters, and it sputters hard as it goes out.
  const sputters = Math.max(0, (noise(own + 210, 0.45 * time) - 0.78) / 0.22, goneOut);
  const lower = sputters * 0.45 * noise(own + 250, 11 * time) + draft * (0.15 + 0.45 * noise(own + 130, 13 * time));
  return 0.2 * breath + 0.17 * waver + 0.13 * shiver - lower - 0.25;
}
/** Pale gold when it burns tall, deep orange when it ducks; every candle is of a slightly different
 * wax. The flame sways, so the light slides between neighbouring LEDs. */
function paintFlame(picture, step, { own, led, strength }, time, { deep, bright, lean_leds }) {
  const at = led * step + lean_leds * (2 * noise(own + 300, 1.7 * time) - 1);
  const heat = clamp((strength - 0.45) / 0.55, 0, 1) + 0.35 * (chanceOf(own) - 0.5);
  const colour = mix(deep, bright, clamp(heat, 0, 1));
  spot(picture, step, at, 0.6, colour, Math.min(1.1, strength), false);
  spot(picture, step, at, 1.6, colour, 0.07 * strength, false);
}
/** The branches catch the light, so they flicker and darken with the flames. */
function paintBranches(picture, places, flames, { halo, halo_leds }) {
  const caught = new Array(places.length).fill(0);           // the light of all flames together
  for (const { led, strength } of flames) {
    // How much of its light reaches each LED.
    const reaches = keep(places, `candle ${led} ${halo_leds}`, () =>
      places.map(place => decay(distance(place, places[led]), halo_leds)));
    for (let index = 0; index < caught.length; index++) caught[index] += strength ** 2 * reaches[index];
  }
  picture.forEach((colour, index) => addTo(colour, halo, caught[index]));
}

// ------------------------------------------------------------------------------- the draughts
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
