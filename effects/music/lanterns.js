/* A choir of lanterns hangs in the tree, and each beat gives the next one its turn.
 * It lights up at once, the louder the larger, and takes its time to go out. Meanwhile it
 * sways with the music.
 */
import {
  Random, TAU, ZTOP, blank, decay, glow, noise, onSurface, pick, placesOf, rise, settle,
} from '../helpers.js';

export default {
  id: 'lanterns', mood: 'party', sound: true,
  defaults: {
    night: [2, 0, 9],
    lamp_1: [255, 100, 8], lamp_2: [255, 10, 40], lamp_3: [0, 200, 90], lamp_4: [40, 60, 255], lamp_5: [255, 0, 150],
    seed: 4,
  },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    for (const beat of sound.beats) {
      if (beat.age > LASTS_S) continue;
      paintLantern(picture, places, nextOf(beat.number, settings), beat, time, settings, 0.85 + 0.15 * sound.level);
    }
    return settle(picture);
  },
};

const LASTS_S = 4.5;
const LANTERNS = 11;
/** Whose turn it is at a beat: all of them once, in an order that is another one each time. Never the same twice. */
function nextOf(number, { seed }) {
  const round = Math.floor(number / LANTERNS);
  const step = 1 + Random(seed + round).randrange(LANTERNS - 1);
  return ((number % LANTERNS) * step + round) % LANTERNS;
}
function paintLantern(picture, places, lantern, { age, strength }, time, settings, sways) {
  // The golden angle and steps of the height: they hang all round the tree, and no two in a line.
  const height = 0.05 + 0.8 * (((lantern * 7) % LANTERNS) / LANTERNS);
  const point = onSurface(TAU * 0.382 * lantern, ZTOP * height, 0.2);
  const colour = pick(
    [settings.lamp_1, settings.lamp_2, settings.lamp_3, settings.lamp_1, settings.lamp_4, settings.lamp_5],
    lantern,
  );
  const flicker = 0.85 + 0.15 * noise(settings.seed * 100 + lantern, 5 * time);
  const softer = 1 - 0.65 * rise(height, 0.45, 0.75); // the tip has so few lights that it would flash
  const light = softer * sways * (0.25 + 0.75 * strength) * flicker * rise(age, -0.02, 0.05) * decay(age, 0.7) * rise(LASTS_S - age, 0, 1);
  glow(picture, places, point, 1.2 + 0.8 * strength, colour, 2.4 * light);
  glow(picture, places, point, 3, colour, 0.16 * light);
}
