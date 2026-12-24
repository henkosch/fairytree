/* The columns of an equalizer. The deepest pitches are on the left and red, the highest on
 * the right and violet, in the order of the rainbow; behind the tree they go back the same
 * way, so from every side neighbours are neighbours in pitch, too. Each is as high as its
 * pitches are loud: it leaps at once and sinks more slowly. Where it peaked a white cap
 * hangs for a moment and falls. Nothing else moves, so whatever does is the music.
 */
import { TAU, addTo, bell, decay, mod, paintBy, rise } from '../helpers.js';

export default {
  id: 'equalizer_music', mood: 'party', sound: true,
  defaults: {
    foot: [3, 1, 5],
    pitch_1: [255, 10, 0], pitch_2: [255, 90, 0], pitch_3: [180, 185, 5],
    pitch_4: [20, 205, 70], pitch_5: [0, 85, 230], pitch_6: [130, 0, 255],
    cap: [255, 235, 215],
  },
  colors(time, settings, sound) {
    const awake = rise(sound.swell, 0, 0.2);
    const columns = columnsNow(sound);
    const colours = columns.map((_, i) => settings[`pitch_${i + 1}`]);
    const foot = settings.foot.map(value => value * awake);
    return paintBy(settings, (height, angle) => {
      const across = mod(angle - LEFT, TAU) / WIDTH;
      const number = Math.floor(across);
      const pitch = number < PITCHES ? number : 2 * PITCHES - 1 - number; // the way back is behind the tree
      const { level, cap } = columns[pitch];
      const inside = awake * (1 - rise(Math.abs(across - number - 0.5), 0.3, 0.5)); // dark between the columns
      const filled = 1 - rise(height, level - 0.05, level + 0.05);
      const brighter = 0.2 + 0.8 * decay(Math.max(0, level - height), 0.12); // only its top, so it moves and does not blink
      const softer = 1 - 0.85 * height; // the tip has so few lights that it would flash
      const colour = [...foot];
      addTo(colour, colours[pitch], 0.9 * softer * inside * filled * brighter);
      addTo(colour, settings.cap, 0.65 * softer * inside * rise(cap, 0.02, 0.1) * bell(height - cap - 0.03, 0.028));
      return colour;
    });
  },
};

const PITCHES = 6; // as many as the ear tells apart (`pitches` in effects/engine/hearing/sound-features.js)
const WIDTH = TAU / (2 * PITCHES);
const LEFT = -0.742; // the angle at the left edge of the tree, seen from where the page looks at it

const LOOKS_BACK_S = 1.6;
const STEP_S = 0.002; // fine enough to tell when each hundredth of a second began, or the columns would tremble
const HIGHEST = 0.88; // of the tree
const STAYS_S = 0.17; // a leap lasts at least so long, or it would be a mere twitch
const SINKS = 1.3; // then: of the tree's height in a second
const HANGS_S = 0.3; // so long a cap stays before it falls
const FALLS = 1.1; // faster and faster: so much of the tree's height in the first second
/** For each pitch how high its column is and where its cap hangs, both 0 to 1. Nothing is remembered: it is as high as
 * the highest peak of the last seconds that has not sunk below it yet. */
function columnsNow(sound) {
  const columns = Array.from({ length: PITCHES }, () => ({ level: 0, cap: 0 }));
  let last = null;
  for (let ago = 0; ago < LOOKS_BACK_S; ago += STEP_S) {
    const then = sound.ago(ago);
    if (then === last) continue;
    last = then;
    const sunk = SINKS * Math.max(0, ago - STAYS_S);
    const fallen = FALLS * Math.max(0, ago - HANGS_S) ** 2;
    columns.forEach((column, pitch) => {
      const loud = HIGHEST * then.pitches[pitch];
      column.level = Math.max(column.level, loud - sunk);
      column.cap = Math.max(column.cap, loud - fallen);
    });
  }
  return columns;
}
