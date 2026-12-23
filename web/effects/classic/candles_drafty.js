/* Candles in a draughty room: now and then a gust comes in somewhere and passes
 * through the tree. The flames flare as it arrives, bow and gutter as it goes
 * by, then slowly stand up again.
 */
import {
  Random, TAU, ZTOP, addTo, allLeds, bell, blank, chanceOf, clamp, decay, distance, happenings, keep, mix, noise,
  placesOf, recent, rgb, rise, strings, turnBy, wireOf,
} from '../helpers.js';

export default {
  id: 'candles_drafty',
  mood: 'calm',
  defaults: {
    count: 14,                        // for a string that holds half of the tree's LEDs; others get their share
    seed: 1903,
    bright: [255, 100, 18], deep: [255, 48, 0],              // a flame that stands tall, and one that ducks
    flicker: 1.3,                     // how restless they are
    lean_leds: 0.8,                   // how far they sway along the wire
    night: [0, 0, 0],
    halo: [38, 9, 0], halo_leds: 2.3, // the branches around a flame catch its light
    light_every_s: 0.7,               // in the beginning, from one match to the next
    burn_min_s: 35, burn_max_s: 120, out_s: 6,               // how long a candle lasts, and how long it takes to go out
    gap_min_s: 2, gap_max_s: 9,       // until the next one is lit
    draft_min_s: 7, draft_max_s: 16,  // the calm between two small draughts
    draft_s: 9,                       // so long one is felt, and as often a gust comes
    draft_speed: 2.6,                 // how fast it goes round the tree, as an angle a second
    speed_leds: 5, gust_seed: 151,    // how fast a gust is
  },
  forString: (settings, number) => ({ ...settings, seed: settings.seed + 508 * (number - 1) }),
  colors(time, settings) {
    const picture = blank(settings, settings.night), places = placesOf(settings);
    const lives = candlesOn(settings).map(candle => lifeAt(time, candle, settings));
    for (const life of lives) paintCandle(picture, places, life, time, settings);
    const gusts = happenings(time, { every: settings.draft_s, lasts: 9, seed: settings.gust_seed });
    return picture.map((colour, index) => {
      const calm = candlelight(colour, 255 / Math.max(255, ...colour));
      let strength = 1;
      for (const gust of gusts) strength *= inGust(places[index], index, gust, time, settings);
      return candlelight(calm, Math.min(Math.max(strength, 0.05), 255 / Math.max(calm[0], 1)));
    });
  },
};
/** Dim light holds no green or blue: the LEDs show their lowest steps of these too strongly, and it would turn green. */
function candlelight([red, green, blue], scale) {
  const strength = red * scale;
  return rgb(strength, green * scale * rise(strength, 20, 80), blue * scale * rise(strength, 80, 180));
}
/** What a gust makes of the light at a place: 1 is as it was. It gets weaker on its way. */
function inGust(place, index, { number, age, point, size }, time, { speed_leds: speed }) {
  const away = distance(place, point), strength = size * decay(away, 22);
  const behind = speed * age - away;                         // below 0: it is not here yet
  if (behind < 0) return 1 + 0.3 * strength * bell(behind + 1, 0.8);
  const guttering = 0.6 + 0.5 * (noise(1000 * number + index, 14 * time) - 0.5);
  return 1 - strength * decay(behind / speed, 0.7) * guttering;
}

// ----------------------------------------------------------------------------- one candle
/** The flame sways between neighbouring LEDs: pale gold when it stands tall, deep orange when it ducks, and each
 * candle is of a slightly different wax. The branches around it catch its light. */
function paintCandle(picture, places, life, time, settings) {
  const { own, led } = life, strength = flame(life, draftAt(places[led].angle, time, settings), time, settings);
  if (strength <= 0) return;
  const step = wireOf(settings)[1] ?? 1, at = led + settings.lean_leds * (2 * noise(own + 300, 1.7 * time) - 1) / step;
  const heat = clamp((strength - 0.45) / 0.55, 0, 1) + 0.35 * (chanceOf(own) - 0.5);
  const colour = mix(settings.deep, settings.bright, clamp(heat, 0, 1));
  paintSpot(picture, at, 0.6 / step, colour, Math.min(1.1, strength));
  paintSpot(picture, at, 1.6 / step, colour, 0.07 * strength);
  places.forEach((place, index) =>
    addTo(picture[index], settings.halo, strength ** 2 * decay(distance(place, places[led]), settings.halo_leds)));
}
function paintSpot(picture, at, width, colour, strength) {
  const middle = Math.round(at), reach = Math.floor(3.5 * width + 1);
  for (let led = middle - reach; led <= middle + reach; led++) {
    if (picture[led]) addTo(picture[led], colour, strength * bell(led - at, width));
  }
}
/** How strong a flame is: about 1 while it burns, never quite still, 0 before and after. */
function flame({ own, lit, out }, draft, time, settings) {
  const age = time - lit, goneOut = clamp((time - out) / settings.out_s, 0, 1);
  if (age < 0) return 0;
  // The match flares, then the wick takes a moment to draw up.
  const kindled = 0.9 * Math.min(1, age / 1.2) + 0.5 * decay(age, 0.12);
  const breath = noise(own, 0.8 * time), waver = noise(own + 50, 3.1 * time), shiver = noise(own + 90, 7.7 * time);
  // Now and then it sputters, and it sputters hard as it goes out.
  const sputters = Math.max(0, (noise(own + 210, 0.45 * time) - 0.78) / 0.22, goneOut);
  const lower = sputters * 0.45 * noise(own + 250, 11 * time) + draft * (0.15 + 0.45 * noise(own + 130, 13 * time));
  const restless = 0.2 * breath + 0.17 * waver + 0.13 * shiver - lower - 0.25;
  return Math.max(0.05, kindled * (0.86 + settings.flicker * restless)) * (1 - goneOut) ** 1.6;
}
/** How strong the small draughts are at a side of the tree, 0 to 1. They travel round it both ways. */
function draftAt(angle, time, { seed, draft_min_s, draft_max_s, draft_s, draft_speed }) {
  const lasts = draft_s + Math.PI / draft_speed, late = 1 - draft_min_s / draft_max_s;
  const drafts = recent(time, { every: draft_max_s, lasts, seed: seed * 131, late });
  return Math.max(0, ...drafts.map(({ age, chance }) => {
    const since = age - Math.abs(turnBy(angle, chance.uniform(0, TAU))) / draft_speed;
    return clamp(since / 0.3, 0, 1) * clamp(1 - since / draft_s, 0, 1) ** 1.5;
  }));
}

// ------------------------------------------------------------- where the candles are, and when
/** The candles of a string, the lowest first: at which LED each `begins`, and the `area` it burns in later. */
const candlesOn = settings => keep(placesOf(settings), `candles ${JSON.stringify(settings)}`, () => {
  const places = likeFirst(settings), size = places.length, chance = Random(settings.seed);
  // Each needs a few LEDs around it, or the string would be all flames.
  const count = clamp(Math.round(2 * settings.count * size / allLeds.length), 1, Math.ceil(size / 8));
  const chosen = [chance.randrange(Math.floor(size / 6))];
  const awayFromAll = place => Math.min(...chosen.map(led => distance(place, places[led]) ** 2));
  while (chosen.length < count) {                            // the farthest from all others, but not quite
    const away = places.map(place => awayFromAll(place) + 2 * chance.random());
    chosen.push(away.indexOf(Math.max(...away)));
  }
  chosen.sort((one, other) => places[one].z - places[other].z);
  const nearest = place => chosen.findIndex(led => distance(place, places[led]) ** 2 === awayFromAll(place));
  const candles = chosen.map((begins, number) => ({ number, begins, area: [], lives: [] }));
  places.forEach((place, led) => candles[nearest(place)].area.push(led));
  return candles;
});
/** The LEDs of a string; for one that is wound beside the first, those of the first. */
function likeFirst(settings) {
  const places = placesOf(settings), [first] = strings;
  if (places.length !== first.length) return places;
  const apart = places.reduce((sum, { z }, index) => sum + Math.abs(z - first[index].z), 0) / places.length;
  return apart < 0.2 * ZTOP ? first : places;
}
/** A candle burns down again and again. When it is lit depends on all before, so its `lives` are worked out in turn,
 * and kept. This is the one it is in: at which `led`, when it is `lit`, and when it goes `out`. */
function lifeAt(time, { number: candle, begins, area, lives }, settings) {
  while (!lives.length || time >= lives.at(-1).next) {
    const number = lives.length, before = lives.at(-1), chance = Random(settings.seed * 1000 + candle * 97 + number);
    // The first ones are lit one after the other, and go out at scattered times.
    const led = before ? chance.choice(area) : begins, lit = before?.next ?? 0.4 + candle * settings.light_every_s;
    const out = lit + chance.uniform(settings.burn_min_s * (before ? 1 : 0.4), settings.burn_max_s);
    const next = out + settings.out_s + chance.uniform(settings.gap_min_s, settings.gap_max_s);
    lives.push({ own: settings.seed * 100 + candle * 31 + number, led, lit, out, next });
  }
  return lives.findLast(life => time >= life.lit) ?? lives[0];
}
