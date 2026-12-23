/* Silent Night, played by the tree: every note rings on small bells around it,
 * as high up as its pitch, and dies away slowly.
 */
import {
  TAU, ZTOP, addTo, bulbId, chanceOf, cycle, decay, glow, noise, onSurface, placesOf, radiusAt, ramp, rise, settle,
  shade,
} from '../helpers.js';
import { crests } from '../lib/curves.js';

export default {
  id: 'silent_night',
  mood: 'calm',
  defaults: {
    eighth_s: 0.4,                    // the length of an eighth note
    rest: 10,                         // the pause before the next verse, in eighths
    low: [255, 80, 8], mid: [255, 170, 80], high: [150, 185, 255],           // the bells, by their pitch
    night: [0, 2, 16],
    bass: [120, 14, 0],               // a soft light at the foot, once in a bar
    seed: 1022,
  },
  colors(time, settings) {
    const places = placesOf(settings), { eighth_s, rest } = settings;
    const { round: verse, age } = cycle(time, (SONG_EIGHTHS + rest) * eighth_s), now = age / eighth_s;
    const picture = places.map((place, index) => {
      const colour = shade(settings.night, 0.4 + 0.6 * noise(settings.seed + bulbId(settings, index), 0.8 * time));
      addTo(colour, settings.bass, 0.75 * bassBeat(now) * decay(place.z, 3.5));
      return colour;
    });
    for (const note of NOTES) paintNote(picture, places, note, sinceStruck(note, now, verse, settings), settings);
    return settle(picture);
  },
};

// ------------------------------------------------------------------------------ the song
/** The melody: [step of the scale, counted from the low C, length in eighths]. */
const MELODY = [
  [4, 3], [5, 1], [4, 2], [2, 6], [4, 3], [5, 1], [4, 2], [2, 6],            // Silent night, holy night
  [8, 4], [8, 2], [6, 6], [7, 4], [7, 2], [4, 6],                            // all is calm, all is bright
  [5, 4], [5, 2], [7, 3], [6, 1], [5, 2], [4, 3], [5, 1], [4, 2], [2, 6],    // round yon virgin mother and child
  [5, 4], [5, 2], [7, 3], [6, 1], [5, 2], [4, 3], [5, 1], [4, 2], [2, 6],    // holy infant, so tender and mild
  [8, 4], [8, 2], [10, 3], [8, 1], [6, 2], [7, 6], [9, 6],                   // sleep in heavenly peace
  [7, 3], [4, 1], [2, 2], [4, 3], [3, 1], [1, 2], [0, 12],                   // sleep in heavenly peace
];
const HIGHEST = 10;
const BAR = 6;                        // eighths
const SONG_EIGHTHS = eighthsOf(MELODY);
/** The same with the moment in the song at which each is struck, in eighths. */
const NOTES = MELODY.map(([step, eighths], number) => (
  { number, pitch: step / HIGHEST, eighths, at: eighthsOf(MELODY.slice(0, number)) }
));
function eighthsOf(melody) {
  return melody.reduce((sum, [, eighths]) => sum + eighths, 0);
}

/** The slow swing under the melody, 0 to 1; it is silent between the verses. */
const bassBeat = now => (now < SONG_EIGHTHS ? crests(Math.cos(TAU * (now / BAR - 0.12)), 1) : 0);

/** How many seconds ago a note was struck; the last ones of a verse ring into the next. Below 0: never yet. */
function sinceStruck({ at }, now, verse, { eighth_s, rest }) {
  const since = now - at, isFromVerseBefore = since < 0 && verse !== 0;
  return (isFromVerseBefore ? since + SONG_EIGHTHS + rest : since) * eighth_s;
}

// ----------------------------------------------------------------------------- the bells
const STRIKE_S = 0.13;                // so quickly a bell comes up
/** A note rings on single bells with dark between them, never as a closed band. Long notes ring longer. */
function paintNote(picture, places, { number, pitch, eighths }, age, settings) {
  const ring = 0.7 + 0.32 * eighths * settings.eighth_s;
  if (age < 0 || age > 5 * ring) return;
  const loud = rise(age, 0, STRIKE_S) * decay(Math.max(0, age - STRIKE_S), ring), size = 0.8 + 0.25 * age / ring;
  const colour = ramp([[0, settings.low], [0.5, settings.mid], [1, settings.high]], pitch);
  const z = ZTOP * (0.1 + 0.8 * pitch), bells = Math.max(2, Math.round(radiusAt(z)));
  const first = TAU * chanceOf(settings.seed + number);
  for (let bell = 0; bell < bells; bell++) {
    const above = 2.6 * (chanceOf(settings.seed * 7 + number * 11 + bell) - 0.5);
    glow(picture, places, onSurface(first + bell * TAU / bells, z + above), size, colour, 1.35 * loud);
  }
}
