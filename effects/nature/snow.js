/* Snowflakes drift down round the tree, settle on the branches and melt, and
 * snow piles up at the foot. Now and then a flurry whirls everything round and
 * blows the pile away.
 */
import {
  Random, TAU, ZTOP, addTo, blank, clamp, cycle, glow, noise, onSurface, placesOf, rise, settle,
} from '../helpers.js';

export default {
  id: 'snow',
  mood: 'calm',
  defaults: {
    count: 36,                                               // so many flakes at a time
    fall_min_s: 7, fall_max_s: 13, melt_s: 7,
    spin: 0.25,                                              // how fast they go round the tree as they fall
    night: [0, 0, 5], flake: [210, 225, 255],
    blanket: 0.3,                                            // how bright the pile gets
    gust_every_s: 45, gust_s: 5,                             // the flurries: how often, how long
    seed: 1212,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    const flurry = flurryAt(time, settings);
    for (let number = 0; number < settings.count; number++) {
      paintFlake(picture, places, number, flurry, time, settings);
    }
    paintPile(picture, places, flurry, settings);
    return settle(picture);
  },
};

/** The nearest flurry: `since` it began, below 0 before, in seconds. It turns the flakes by an
 * angle, `whirl`, and tears them up by `lift`. It makes two whole turns, so all are back where they were. */
function flurryAt(time, { gust_every_s, gust_s }) {
  const { age } = cycle(time, gust_every_s), since = age - 0.75 * gust_every_s;
  const share = clamp(since / gust_s, 0, 1), strength = Math.sin(Math.PI * share);
  return { since, strength, whirl: 2 * TAU * rise(share, 0, 1), lift: 2.5 * strength };
}

const SKY = ZTOP + 3;                                        // where the flakes come from
/** One flake falls, lies on its branch and melts; then the next one comes in its place. */
function paintFlake(picture, places, number, flurry, time, settings) {
  const lasts = settings.fall_max_s + settings.melt_s + 2;
  const { round, age } = cycle(time, lasts, number * lasts / settings.count);
  const chance = Random(settings.seed * 100 + number * 1000 + round);
  const start = chance.uniform(0, TAU), branch = ZTOP * chance.uniform(0, 0.9) ** 1.3, way = SKY - branch;
  const falls = chance.uniform(settings.fall_min_s, settings.fall_max_s) * way / SKY;
  const lies = age - falls;                                  // below 0 while it is in the air
  if (lies >= settings.melt_s) return;

  const drifted = Math.min(age, falls), wavering = 0.3 * Math.sin(1.3 * drifted + number);
  const angle = start + settings.spin * drifted + wavering + flurry.whirl;
  const glitter = 0.6 + 0.4 * noise(settings.seed + number, 3 * time);
  if (lies < 0) {
    const z = SKY - way * age / falls + flurry.lift;
    glow(picture, places, onSurface(angle, z, 0.6), 0.85, settings.flake, glitter);
  } else {
    const left = (1 - lies / settings.melt_s) ** 1.3 * (1 - flurry.strength);
    glow(picture, places, onSurface(angle, branch + flurry.lift, 0.2), 0.7, settings.flake, 0.55 * left * glitter);
  }
}

/** The snow on the lowest branches grows from flurry to flurry, and the next one takes it. */
function paintPile(picture, places, { since }, { blanket, flake, gust_every_s, gust_s }) {
  const isBlowing = since >= 0 && since < gust_s, sinceLast = since < 0 ? since + gust_every_s : since;
  const grown = isBlowing ? 1 - rise(since, 0, gust_s) : rise(sinceLast, gust_s, gust_every_s);
  places.forEach(({ z }, index) => addTo(picture[index], flake, blanket * grown * Math.exp(-z / 1.6)));
}
