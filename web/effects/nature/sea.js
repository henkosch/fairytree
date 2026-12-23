/* A sea that glows in the dark, like plankton at night. Every bulb breathes by
 * itself in deep blue and teal. Something touches the water: a wave of sparks
 * spreads over the tree and leaves an afterglow. Now and then a violet
 * jellyfish drifts up, its bell pulsing, its tentacles sparkling behind it.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blink, bulbId, chanceOf, comeAndGo, cycle, decay, distance, glints, happenings, mix,
  noise, onSurface, ownSeed, placesOf, radiusAt, settle, shade, turnBy,
} from '../helpers.js';

export default {
  id: 'sea',
  mood: 'calm',
  defaults: {
    water_1: [0, 22, 85], water_2: [0, 75, 85],              // every bulb wanders between them
    spark: [90, 230, 255], flash: [225, 245, 255],
    wave_s: 5, reach_leds: 12, speed_leds: 7,                // the waves: how often, how far, how fast
    glint_s: 6,
    jelly: [170, 40, 255], jelly_every_s: 28,
    seed: 61,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((place, index) => {
      const own = ownSeed(settings, index), colour = water(place, own, time, settings);
      addTo(colour, settings.spark, 0.9 * glints(time, own + 3, settings.glint_s, 0.6, 0.08, 0.35));
      return colour;
    });
    // A wave can be seen until it has come to its end, and glowed out there.
    const lasts = settings.reach_leds / settings.speed_leds + 3;
    for (const wave of happenings(time, { every: settings.wave_s, lasts, seed: settings.seed })) {
      paintWave(picture, places, wave, settings);
    }
    paintJellyfish(picture, places, time, settings);
    return settle(picture);
  },
};

/** Each bulb breathes at its own slow pace and in its own shade, and a swell rolls up the tree. */
function water({ angle, z }, own, time, settings) {
  const pace = 0.12 + 0.25 * chanceOf(own), breath = 0.3 + 0.7 * noise(own + 1, pace * time);
  const swell = 0.7 + 0.3 * Math.sin(0.35 * z - 0.6 * time + angle);
  return shade(mix(settings.water_1, settings.water_2, noise(own + 2, 0.07 * time)), breath * swell);
}

/** The wave runs from bulb to bulb: each flashes as it arrives, some twice, and glows for a while. */
function paintWave(picture, places, { number, age, point, size }, settings) {
  const reach = settings.reach_leds * size;
  const front = mix(settings.spark, settings.flash, 0.6), afterglow = mix(settings.water_2, settings.spark, 0.5);
  places.forEach((place, index) => {
    const away = distance(place, point);
    if (away > reach) return;
    const own = ownSeed(settings, index) + 7 * number;       // another wave, another flash
    const since = age - away / settings.speed_leds - 0.2 * chanceOf(own);              // below 0: it is not here yet
    if (since < 0) return;
    const strength = (1 - away / reach) ** 0.7 * (0.45 + 0.55 * chanceOf(own + 1)), isDouble = chanceOf(own + 2) < 0.4;
    const light = blink(since, 0.04, 0.12) + (isDouble ? 0.8 * blink(since - 0.11, 0.03, 0.1) : 0);
    addTo(picture[index], front, strength * light);
    addTo(picture[index], afterglow, strength * 0.5 * decay(since, 1.4));
  });
}

// ------------------------------------------------------------------------ the jellyfish
const JELLY_S = 14, STROKE_S = 1.6;                          // its life, and one beat of its bell
function paintJellyfish(picture, places, time, settings) {
  const { round, age } = cycle(time, settings.jelly_every_s), chance = Random(settings.seed * 59 + round);
  if (age >= JELLY_S || chance.random() >= 0.85) return;
  const z = ZTOP * (0.12 + 0.65 * age / JELLY_S), angle = chance.uniform(0, TAU) + 0.3 * Math.sin(0.4 * age);
  const middle = onSurface(angle, z), stroke = Math.sin(TAU * age / STROKE_S), size = 2.3 + 0.7 * stroke;
  const strength = comeAndGo(age, JELLY_S, 2, 2);
  places.forEach((place, index) => {
    const beside = turnBy(place.angle, angle) * Math.max(radiusAt(place.z), 0.8);
    let light = bellLight(distance(place, middle), size, stroke);
    if (sparkles(bulbId(settings, index), time)) light += tentacleLight(z - place.z, beside, size);
    addTo(picture[index], settings.jelly, light * strength);
  });
}
/** Its bell is a bright skin, brightest when it is drawn together, with a faint glow inside. */
function bellLight(away, size, stroke) {
  if (away > size + 3) return 0;
  return bell(away - size, 0.8) * (0.8 - 0.3 * stroke) + 0.3 * bell(away, size);
}
/** Its tentacles hang seven LED spacings down and get fainter. */
function tentacleLight(below, beside, size) {
  const isTentacle = below > 0.6 * size && below < size + 7 && Math.abs(beside) < 1.8;
  return isTentacle ? 0.45 * (1 - (below - size) / 7) : 0;
}
/** Eight times a second chance says anew which bulbs of the tentacles are lit. */
const sparkles = (number, time) => chanceOf(number * 13 + Math.floor(8 * time)) > 0.6;
