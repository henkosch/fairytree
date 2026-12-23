/* The columns of an equalizer stand round the tree, and each is as high as its
 * pitches are loud: the bass blue and purple at the foot, all of it up into the pink.
 * They leap at once and sink more slowly. Where one peaked a white cap hangs for a
 * moment and falls.
 */
import { TAU, addTo, bell, clamp, mod, noise, paintBy, ramp, rise } from '../../effects/helpers.js';

export default {
  id: 'equalizer',
  defaults: {
    foot: [3, 0, 9], low: [20, 30, 255], mid: [150, 10, 255], high: [255, 15, 110], cap: [255, 235, 215], seed: 91,
  },
  colors(time, settings, sound) {
    const awake = rise(sound.swell, 0, 0.2);
    const columns = columnsNow(time, settings, sound);
    const scale = [[0, settings.low], [0.4, settings.mid], [0.8, settings.high]];
    return paintBy(settings, (height, angle) => {
      const across = (COLUMNS * mod(angle - TURNS_BY * time, TAU)) / TAU;
      const number = Math.floor(across);
      const { level, cap } = columns[number];
      const inside = awake * (1 - rise(Math.abs(across - number - 0.5), 0.22, 0.44)); // dark between the columns
      const filled = 1 - rise(height, level - 0.06, level + 0.06);
      const brighter = 0.12 + 0.88 * clamp(height / Math.max(level, 0.1), 0, 1) ** 3; // towards the top of the column
      const colour = settings.foot.map(value => value * awake);
      const softer = 0.95 - 0.42 * height; // the tip has so few lights that it would flash
      addTo(colour, ramp(scale, height), softer * inside * filled * brighter);
      addTo(colour, settings.cap, 0.9 * inside * bell(height - cap - 0.03, 0.028));
      return colour;
    });
  },
};

const TURNS_BY = 0.18; // all of it goes slowly round the tree: so much of an angle a second
/** From the bass to the treble and back again: so half of the tree, which is what one sees, has all of it. */
const PITCHES = [0, 0.5, 1, 1.5, 2, 1.5, 1, 0.5]; // 0 is the bass, 1 the middle, 2 the treble
const COLUMNS = PITCHES.length;

const LOOKS_BACK_S = 1.6;
const STEP_S = 0.002; // fine enough to tell when each hundredth of a second began, or the columns would tremble
const STAYS_S = 0.1; // a leap lasts at least so long, or it would be a mere twitch
const SINKS = 0.45; // then: of the tree's height in a second
const HANGS_S = 0.3; // so long a cap stays before it falls
const FALLS = 1.1; // faster and faster: so much of the tree's height in the first second
/** For each column how high it is and where its cap hangs, both 0 to 1. Nothing is remembered: it is as high as the
 * highest peak of the last seconds that has not sunk below it yet. */
function columnsNow(time, settings, sound) {
  const columns = PITCHES.map((pitch, number) => ({ pitch, level: 0, cap: 0, ...ownWay(number, time, settings) }));
  let last = null;
  for (let ago = 0; ago < LOOKS_BACK_S; ago += STEP_S) {
    const then = sound.ago(ago);
    if (then === last) continue;
    last = then;
    const sunk = SINKS * Math.max(0, ago - STAYS_S);
    const fallen = FALLS * Math.max(0, ago - HANGS_S) ** 2;
    for (const column of columns) {
      const loud = column.reach * heightOf(loudnessAt(column.pitch, then));
      column.level = Math.max(column.level, loud - sunk, column.least);
      column.cap = Math.max(column.cap, loud - fallen, column.least);
    }
  }
  return columns;
}
/** No two of them are quite alike, not even those of the same pitch; and in a soft passage they sway a little. */
function ownWay(number, time, { seed }) {
  const own = 10 * seed + number;
  return { reach: 0.5 + 0.6 * noise(own, 0.6 * time), least: 0.02 + 0.4 * noise(own + 50, 0.7 * time) ** 2 };
}
/** How loud it was there: the ear tells three parts, and between two of them is what they have in common. */
function loudnessAt(pitch, { bass, middle, treble }) {
  return pitch < 1 ? bass + (middle - bass) * pitch : middle + (treble - middle) * (pitch - 1);
}
/** What is soft shows more than its number says, or only drums would be seen. */
const heightOf = loudness => loudness ** 0.65;
