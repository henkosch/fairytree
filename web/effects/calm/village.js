/* A sleeping village: windows light and go dark on the hillside, somebody walks
 * the road with a lantern, the moon hangs among the stars, now and then one falls.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blank, bulbId, chanceOf, comeAndGo, cycle, decay, distance, glow, noise, onSurface,
  placesOf, rise, settle, tintTo, trail, wide,
} from '../helpers.js';

export default {
  id: 'village',
  mood: 'calm',
  defaults: {
    night: [1, 3, 18],
    lamp: [255, 60, 6],               // the lantern on the road
    star: [185, 205, 255], moon: [255, 205, 130],
    seed: 1033,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    paintHillside(picture, places, time, settings);
    paintLight(picture, places, walker(time), LANTERN_SIZE, settings.lamp, 1);
    paintLight(picture, places, moon(time), MOON_SIZE, settings.moon, 0.95);
    paintFallingStar(picture, places, time, settings);
    return settle(picture);
  },
};

// ---------------------------------------------------------------- the windows and the stars
/** Half of the bulbs on the hill are windows, three quarters of those above it stars; the rest stay dark. */
function paintHillside(picture, places, time, settings) {
  places.forEach((place, index) => {
    const number = bulbId(settings, index), own = settings.seed * 31 + number * 5;
    const isOnHill = place.z / ZTOP < hilltop(place.angle), lot = chanceOf(own);
    if (isOnHill && lot < 0.5) {
      const light = windowLight(own, number, time, settings);
      if (light > 0) addTo(picture[index], Random(own + 4).choice(WINDOWS), light);
    } else if (!isOnHill && lot < 0.75) {
      const twinkle = rise(noise(settings.seed + 3 * number, 0.9 * time), 0.45, 0.95);
      addTo(picture[index], settings.star, 0.08 + 0.9 * twinkle);
    }
  });
}
/** How high the hill reaches, as a share of the tree: two gentle humps. */
const hilltop = angle => 0.57 + 0.05 * Math.sin(2 * angle + 1);

const WINDOWS = [[255, 120, 18], [255, 95, 10], [255, 160, 65], [255, 60, 12]];
/** Someone comes home, sits by a candle or a lamp, and goes to bed. */
function windowLight(own, number, time, { seed }) {
  const evening = 13 + 14 * chanceOf(own + 1), lot = chanceOf(own + 3);
  const { age } = cycle(time, evening, chanceOf(own + 2) * evening);
  const awake = evening * (0.4 + 0.3 * lot), flickers = lot < 0.4 ? 4 : 0.9;           // a candle is restless
  return comeAndGo(age, awake + 1.2, 0.5, 1.2) * (0.55 + 0.45 * noise(seed + number, flickers * time));
}

// ----------------------------------------------------------------- the lantern and the moon
const LANTERN_SIZE = Math.sqrt(1.5), MOON_SIZE = Math.sqrt(1.6);           // 1.2 and 1.3 LED spacings
/** The bulbs around the point take on its colour. */
function paintLight(picture, places, point, size, colour, strength) {
  const width = wide(size);
  places.forEach((place, index) => {
    tintTo(picture[index], colour, strength * bell(distance(place, point), width));
  });
}
/** Somebody goes round and round on a road that rises and falls; the lantern swings with the steps. */
function walker(time) {
  const angle = 0.33 * time, road = ZTOP * (0.27 + 0.1 * Math.sin(1.7 * angle));
  return onSurface(angle, road + 0.25 * Math.sin(5 * time));
}
/** The moon wanders the other way, much slower. */
const moon = time => onSurface(1.2 - 0.11 * time, 0.84 * ZTOP);

// ------------------------------------------------------------------------ the falling star
const FALL_EVERY_S = 12, FALLS_S = 1;
const FALLING = [215, 228, 255];
/** It falls aslant from the tip. Its light stays where it flew, and fades. */
function paintFallingStar(picture, places, time, { seed }) {
  const { round, age } = cycle(time, FALL_EVERY_S), chance = Random(seed * 17 + round);
  const since = age - chance.uniform(0, 7), angle = chance.uniform(0, TAU), way = chance.random() < 0.5 ? -1 : 1;
  const star = flown => onSurface(angle + 1.7 * way * flown, ZTOP * (0.98 - 0.36 * flown));
  for (const { born, age: faded } of trail(since, 0.025, 2)) {
    const isFlying = born >= 0 && born <= FALLS_S;
    if (isFlying) glow(picture, places, star(born), 0.7, FALLING, 0.6 * rise(faded, 0, 0.06) * decay(faded, 0.28));
  }
}
