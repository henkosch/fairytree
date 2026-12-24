/* Northern lights with bulbs flaring up in them, like frozen dew. */
import { recent, rgb, rise, shade } from '../helpers.js';
import { AURORA, alongTheWire, roundTheTree } from './aurora.js';

const SPARKLING = {
  ...AURORA,
  spark_interval_s: 0.31,             // from one spark to the next, on 200 LEDs
  spark_min_s: 0.14, spark_max_s: 0.21,
  rise_s: 0.025, fade_start_s: 0.055,
};
const STARDUST = { ...SPARKLING, spark_interval_s: 0.0775 };

export default [
  { id: 'aurora_sparkle', mood: 'calm', defaults: SPARKLING, colors: onTheWire },
  { id: 'aurora_sparkle_3d', mood: 'calm', defaults: SPARKLING, colors: onTheTree },
  { id: 'aurora_stardust', mood: 'calm', defaults: STARDUST, colors: onTheWire },
  { id: 'aurora_stardust_3d', mood: 'calm', defaults: STARDUST, colors: onTheTree },
];

function onTheTree(time, settings) {
  return withSparks(roundTheTree(time, settings), time, settings);
}
function onTheWire(time, settings) {
  return withSparks(alongTheWire(time, settings), time, settings);
}
/** Lets one bulb after the other flare up. */
function withSparks(picture, time, settings) {
  // They come as often to every bulb, however many there are, and each string has sparks of its own.
  const every = settings.spark_interval_s * 200 / picture.length, seed = 1e6 * settings.string;
  for (const { age, chance } of recent(time, { every, lasts: settings.spark_max_s, seed })) {
    const index = chance.randrange(picture.length), strength = chance.uniform(0.55, 0.9);
    const lasts = chance.uniform(settings.spark_min_s, settings.spark_max_s);
    picture[index] = flaring(picture[index], strength * sparkLight(age, lasts, settings));
  }
  return picture;
}
/** A quick rise, one frame near the peak, then a soft fade. */
const sparkLight = (age, lasts, { rise_s: up, fade_start_s: fades }) =>
  Math.min(1, age / up) * (1 - rise(age, fades, lasts));
/** The colour of a bulb, brighter: at strength 1 as bright as it can be. */
function flaring(colour, strength) {
  const brightest = Math.max(...colour);
  return rgb(...shade(colour, 1 + strength * (255 - brightest) / Math.max(brightest, 1)));
}
