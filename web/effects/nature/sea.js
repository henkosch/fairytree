/* A sea that glows in the dark, like plankton at night. Every bulb breathes by
 * itself in deep blue and teal. Something touches the water: a wave of sparks
 * spreads over the tree and leaves an afterglow. Now and then a violet
 * jellyfish drifts up, its bell pulsing, its tentacles sparkling behind it.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blink, bulbId, chanceOf, clamp, comeAndGo, cycle, decay, distance, mix, noise,
  onSurface, placesOf, radiusAt, recent, settle, shade, somewhere, turnBy,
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
      const own = ownNumber(index, settings), colour = water(place, own, time, settings);
      addTo(colour, settings.spark, glint(own, time, settings.glint_s));
      return colour;
    });
    for (const touch of touches(time, settings)) paintWave(picture, places, touch, time, settings);
    paintJellyfish(picture, places, time, settings);
    return settle(picture);
  },
};

/** The beginning of all chance of a bulb. */
const ownNumber = (index, settings) => settings.seed * 1000 + bulbId(settings, index) * 5;
/** Each bulb breathes at its own slow pace and in its own shade, and a swell rolls up the tree. */
function water({ angle, z }, own, time, settings) {
  const pace = 0.12 + 0.25 * chanceOf(own), breath = 0.3 + 0.7 * noise(own + 1, pace * time);
  const swell = 0.7 + 0.3 * Math.sin(0.35 * z - 0.6 * time + angle);
  return shade(mix(settings.water_1, settings.water_2, noise(own + 2, 0.07 * time)), breath * swell);
}
/** Now and then a bulb sparkles softly, sometimes twice. */
function glint(own, time, every) {
  const ownTime = time + chanceOf(own + 3) * every, latest = Math.floor(ownTime / every);
  let level = 0;
  for (const k of [latest - 1, latest]) {
    if (chanceOf(own * 31 + k) > 0.6) continue;
    const age = ownTime - (k + chanceOf(own * 37 + k)) * every, isDouble = chanceOf(own * 41 + k) < 0.35;
    const light = blink(age, 0.08, 0.35) + (isDouble ? 0.7 * blink(age - 0.13, 0.05, 0.25) : 0);
    level += light * (0.5 + 0.4 * chanceOf(own * 43 + k));
  }
  return level;
}

// ---------------------------------------------------------------------------- the waves
/** How long a wave can be seen: until it has come to its end, and glowed out there. */
const waveLasts = ({ reach_leds: reach, speed_leds: speed }) => reach / speed + 3;
/** What touches the water, at irregular moments, sometimes a second time close by: { at, point, size, number }. */
function touches(time, settings) {
  const lasts = waveLasts(settings), list = [];
  for (const k of recent(time, settings.wave_s, lasts)) {
    const chance = Random(settings.seed * 47 + k), { angle, z, point } = somewhere(chance, 0.02, 0.9);
    const at = (k + chance.uniform(0, 0.7)) * settings.wave_s;
    list.push({ at, point, size: chance.uniform(0.7, 1.1), number: k * 7 });
    if (chance.random() < 0.4) {
      const later = at + chance.uniform(0.3, 0.9), beside = angle + chance.uniform(-0.8, 0.8);
      const above = clamp(z + chance.uniform(-5, 5), 1, ZTOP - 2);
      list.push({ at: later, point: onSurface(beside, above), size: 0.6, number: k * 7 + 1 });
    }
  }
  return list.filter(({ at }) => time >= at && time <= at + lasts);
}
/** The wave runs from bulb to bulb: each flashes as it arrives, some twice, and glows for a while. */
function paintWave(picture, places, touch, time, settings) {
  const reach = settings.reach_leds * touch.size;
  const front = mix(settings.spark, settings.flash, 0.6), afterglow = mix(settings.water_2, settings.spark, 0.5);
  places.forEach((place, index) => {
    const away = distance(place, touch.point);
    if (away > reach) return;
    const own = ownNumber(index, settings) + touch.number;
    const age = time - (touch.at + away / settings.speed_leds + 0.2 * chanceOf(own));
    if (age < 0) return;
    const strength = (1 - away / reach) ** 0.7 * (0.45 + 0.55 * chanceOf(own + 1)), isDouble = chanceOf(own + 2) < 0.4;
    const light = blink(age, 0.04, 0.12) + (isDouble ? 0.8 * blink(age - 0.11, 0.03, 0.1) : 0);
    addTo(picture[index], front, strength * light);
    addTo(picture[index], afterglow, strength * 0.5 * decay(age, 1.4));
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
