/* Peppermint ribbons wound round the tree like a candy cane, with a satin
 * gleam that wanders over them.
 */
import {
  TAU, addTo, bell, crests, decay, distance, happenings, mix, pick, placesOf, rgb, settle, shade, smooth,
} from '../helpers.js';
import { wire } from '../lib/wire.js';

const WALTZ = {
  stripe_1: [170, 1, 4], stripe_2: [214, 6, 8], stripe_3: [250, 139, 38], stripe_4: [159, 107, 60],
  stripe_5: [0, 72, 26], stripe_6: [0, 118, 45], stripe_7: [167, 107, 57], stripe_8: [227, 70, 5],
  ribbon_s: TAU / 1.42,               // 4.4: until the ribbons have turned once
  sway_s: TAU / 0.89,                 // 7.1: until they have swayed to and fro
  shine_s: TAU / 1.95,                // 3.2: until the gleam has passed
};
const WAVE = {
  ...WALTZ,
  every_s: 5, speed_leds: 6,          // the waves: how often, how fast
  glow_s: 1.2,                        // so long the ribbons glow after one has passed
  ambient: 0.05,                      // how much of them can be seen in the dark
  seed: 173,
};
export default [
  { id: 'candy_waltz', mood: 'calm', defaults: WALTZ, colors: alongTheWire },
  { id: 'candy_waltz_3d', mood: 'calm', defaults: WALTZ, colors: roundTheTree },
  { id: 'candy_wave', mood: 'party', defaults: WAVE, colors: inWaves },
];

// --------------------------------------------------------------------------- the ribbons
/** Each ribbon goes twice round the tree. */
function roundTheTree(time, settings) {
  const candy = candyAt(time, settings);
  return placesOf(settings).map(({ height, angle }) => {
    const climb = TAU * height;
    return rgb(...candy(angle + 2 * climb, 2 * climb, angle + 5 * climb));
  });
}
/** The first version: the same stripes along the wire. */
function alongTheWire(time, settings) {
  const candy = candyAt(time, settings), { step } = wire(settings);
  return placesOf(settings).map((_, index) => {
    const way = TAU * (index * step) / 200;
    return rgb(...candy(5 * way, 2 * way, 8 * way));
  });
}
/** The sweet at a moment, as a function of three angles that say where one looks: how far `across`
 * the stripes, a whole turn for all eight; how far `along` them, for their swaying; and where in the `gleam`. */
function candyAt(time, settings) {
  const stripes = [1, 2, 3, 4, 5, 6, 7, 8].map(number => settings[`stripe_${number}`]);
  const turned = lasts => TAU * time / lasts;
  const ribbon = turned(settings.ribbon_s), sway = turned(settings.sway_s), shine = turned(settings.shine_s);
  return (across, along, gleam) => {
    const swayed = across - ribbon + 0.62 * Math.sin(sway + along);
    const stripe = stripes.length * swayed / TAU, before = Math.floor(stripe);
    const colour = mix(pick(stripes, before), pick(stripes, before + 1), smooth(stripe - before));
    return shade(colour, 0.53 + 0.47 * crests(Math.cos(gleam + shine), 2));
  };
}

// ------------------------------------------------------------------- the waves in the dark
const EDGE = [255, 225, 170];
/** A dark tree. Now and then a wave spreads from a point and lights up the ribbons
 * behind its bright edge, which then slowly go dark. */
function inWaves(time, settings) {
  const waves = happenings(time, { every: settings.every_s, lasts: 9, seed: settings.seed });
  const places = placesOf(settings);
  return settle(roundTheTree(time, settings).map((candy, index) => {
    const { edge, lit } = waveAt(places[index], waves, settings);
    const colour = shade(candy, Math.min(lit, 1.2));
    addTo(colour, EDGE, 0.8 * edge);
    return colour;
  }));
}
/** What the waves do to an LED: the bright `edge` of one that passes, and how much of the candy is `lit`. */
function waveAt(place, waves, { ambient, speed_leds: speed, glow_s }) {
  let edge = 0, lit = ambient;
  for (const { age, point, size } of waves) {
    const behind = speed * age - distance(place, point);              // below 0: it is not here yet
    const passing = bell(behind, 1);
    edge += size * passing * decay(age, 4);
    // The candy lights up as the edge goes by. At once it would be a jump.
    lit += size * decay(behind, glow_s * speed) * (1 - passing);
  }
  return { edge, lit };
}
