/* Chimes: each note rings out from its bulb as a double wave of light that
 * spreads through the whole tree.
 */
import {
  addTo, bell, blank, clamp, cycle, decay, distance, glow, landmarks, mod, pick, placesOf, rgb, settle, wireOf,
} from '../helpers.js';

const defaults = {
  sky: [1, 2, 12],
  colour_1: [15, 137, 255], colour_2: [143, 53, 221], colour_3: [2, 210, 156], colour_4: [208, 122, 255],
  beat_s: 1.26,                       // from one note to the next
  tempo: 0.6,
};
export default [
  { id: 'echoes', mood: 'party', defaults, colors: alongTheWire },
  { id: 'echoes_3d', mood: 'party', defaults, colors: roundTheTree },
];

const STRIKE = [158, 197, 250];       // the bulb that is struck
const SHEEN = [94, 126, 117];         // on the crest of a wave
/** Where the notes ring, one after the other: at so many of 200 LEDs. */
const MELODY = [13, 96, 153, 57, 178, 120, 35, 75];

function roundTheTree(time, settings) {
  const places = placesOf(settings), picture = blank(settings, settings.sky);
  for (const { bulb, colour, loud, waves } of notes(time, settings)) {
    const point = landmarks[Math.floor(bulb * landmarks.length / 200)];
    glow(picture, places, point, 1.6, STRIKE, loud);
    for (const wave of waves) paintWave(picture, places, point, wave, colour);
  }
  return settle(picture);
}
/** A shell of light around the bulb: the farther it has come, at most 26 LED spacings, the thicker it is. */
function paintWave(picture, places, point, { share, opened, strength }, colour) {
  const radius = 26 * opened, width = 0.9 + 1.6 * share;
  places.forEach((place, index) => {
    const away = distance(place, point) - radius;
    if (Math.abs(away) > 3 * width) return;
    addTo(picture[index], colour, strength * bell(away, width));
    addTo(picture[index], SHEEN, strength ** 2 * bell(away, 0.8));
  });
}

/** The first version: the same along the wire, where a wave is two lights that run apart. */
function alongTheWire(time, settings) {
  const picture = blank(settings, settings.sky), wire = wireOf(settings);
  for (const { bulb, colour, loud, waves } of notes(time, settings)) {
    paintSpot(picture, wire, bulb, 1.6, STRIKE, loud);
    for (const { share, opened, strength } of waves) {
      for (const at of [bulb - 72 * opened, bulb + 72 * opened]) {
        paintSpot(picture, wire, at, 1.15 + 2.7 * share, colour, strength);
        paintSpot(picture, wire, at, 0.8, SHEEN, strength ** 2);
      }
    }
  }
  return picture.map(colour => rgb(...colour));
}
/** A soft light on the wire. The picture is made for 200 LEDs; on more of them it begins again. */
function paintSpot(picture, wire, at, width, colour, strength) {
  wire.forEach((way, index) => {
    const away = mod(way - at + 100, 200) - 100;
    if (Math.abs(away) < 4 * width) addTo(picture[index], colour, strength * bell(away, width));
  });
}

// ----------------------------------------------------------------------------- the notes
/** The last four notes: older ones cannot be seen any more. */
function notes(time, { tempo, beat_s, colour_1, colour_2, colour_3, colour_4 }) {
  const { round, age } = cycle(time * tempo, beat_s);
  return [3, 2, 1, 0].map(back => {
    const colour = pick([colour_1, colour_2, colour_3, colour_4], round - back);
    return noteAt(round - back, age + back * beat_s, colour);
  });
}
/** A note so many seconds after it was struck: at which `bulb` it rings, how `loud`
 * that still is, and the two waves that it sends out. */
function noteAt(number, age, colour) {
  const loud = Math.min(1, 5 * age) * decay(age, 0.6), waves = [waveAt(age, 1), waveAt(age - 0.55, 0.52)];
  return { bulb: pick(MELODY, number), colour, loud, waves: waves.filter(({ share }) => share > 0 && share < 1) };
}
const WAVE_S = 3.7;                   // so long a wave lives
/** A wave after so many seconds: the `share` of its life that is over, how far it has `opened`, 0 to 1,
 * quickly at first, then slower and slower, and its `strength`, up to `most`. */
function waveAt(age, most) {
  const share = age / WAVE_S, left = clamp(1 - share, 0, 1);
  return { share, opened: 1 - left ** 1.6, strength: most * Math.sin(Math.PI * left) ** 0.8 };
}
