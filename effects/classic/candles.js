/* Candles on an old-fashioned tree: lit one by one from the bottom up, they
 * flicker and sway, now and then in a draught. Each burns down after a while,
 * and a new one is lit elsewhere.
 */
import {
  Random, TAU, addTo, bell, chanceOf, comeAndGo, cycle, decay, distance, mix, noise, ownSeed, placesOf, recent, rise,
  settle, turnBy, wireOf,
} from '../helpers.js';

export const CANDLES = {
  count: 14,                          // on a string of 200 LEDs
  bright: [255, 100, 18], deep: [255, 48, 0],                // a flame that stands tall, and one that ducks
  halo: [38, 9, 0], halo_leds: 2.3,   // the branches around it catch its light
  night: [0, 0, 0],
  flicker: 1.3,                       // how restless the flames are
  burn_min_s: 40, burn_max_s: 120,    // how long a candle lasts
  draft_every_s: 12, draft_speed: 2.6,                       // how fast it goes round the tree, as an angle a second
  seed: 1903,
};
export default {
  id: 'candles_3d',
  mood: 'calm',
  defaults: CANDLES,
  colors(time, settings) {
    const places = placesOf(settings), wire = wireOf(settings), candles = candlesAt(time, settings);
    return settle(places.map((place, index) => {
      const colour = [...settings.night];
      for (const { led, sways, height, wax } of candles) {
        addTo(colour, wax, height * bell(wire[index] - wire[led] - sways, 0.6));
        addTo(colour, settings.halo, height ** 2 * decay(distance(place, places[led]), settings.halo_leds));
      }
      return colour;
    }));
  },
};

/** Each candle has its own stretch of the wire. It burns at one LED there, and when it is over, a new one at another. */
export function candlesAt(time, settings) {
  const places = placesOf(settings), count = Math.ceil(settings.count * places.length / 200);
  return Array.from({ length: count }, (_, number) => {
    const own = ownSeed(settings, number), lasts = Random(own).uniform(settings.burn_min_s, settings.burn_max_s);
    const { round, age } = cycle(time, lasts, lasts * chanceOf(own + 1)), chance = Random(100 * own + round);
    const led = Math.floor((number + chance.random()) * places.length / count);
    // In the beginning they are lit from the bottom up, within ten seconds.
    const burns = rise(time - 10 * places[led].height, 0, 1) * comeAndGo(age, lasts - 4, 1, 6);
    const height = burns * restless(own, time, settings) * (1 - 0.4 * draughtAt(places[led], time, settings));
    return {
      led, height,
      sways: 1.6 * noise(own + 2, 1.7 * time) - 0.8,         // to and fro between the neighbouring LEDs
      wax: mix(settings.deep, settings.bright, rise(height + chance.uniform(-0.1, 0.1), 0.4, 1)),
    };
  });
}
/** How tall a flame stands, about 1: it breathes, wavers and shivers, and now and then it sputters. */
function restless(own, time, { flicker }) {
  const breath = noise(own, 0.8 * time), waver = noise(own + 1, 3.1 * time), shiver = noise(own + 2, 7.7 * time);
  const sputters = rise(noise(own + 3, 0.45 * time), 0.75, 1) * noise(own + 4, 11 * time);
  return 0.86 + flicker * (0.2 * breath + 0.17 * waver + 0.13 * shiver - 0.45 * sputters - 0.25);
}
/** How far a draught bows the flames at a place, 0 to 1: it comes in at one side and goes round the tree both ways. */
function draughtAt({ angle }, time, { draft_every_s, draft_speed, seed }) {
  let bows = 0;
  for (const { age, chance } of recent(time, { every: draft_every_s, lasts: 4, seed })) {
    const since = age - Math.abs(turnBy(angle, chance.uniform(0, TAU))) / draft_speed;
    bows = Math.max(bows, comeAndGo(since, 2.2, 0.3, 1.9));
  }
  return bows;
}
