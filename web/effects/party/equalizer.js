/* Columns of light jump to the beat like an equalizer. Where each of them
 * peaked a white cap hangs for a moment, then sinks and fades.
 */
import {
  TAU, addTo, beatAt, bell, chanceOf, clamp, comeAndGo, decay, mod, paintBy, ramp, rise, trail,
} from '../helpers.js';

export default {
  id: 'equalizer',
  mood: 'party',
  flashes: true,
  defaults: {
    bpm: 118,
    columns: 7,                       // round the tree
    low: [20, 30, 255], mid: [150, 10, 255], high: [255, 15, 110],
    cap: [255, 235, 215],
    seed: 911,
  },
  colors(time, settings) {
    const beats = beatAt(time, settings);
    const columns = Array.from({ length: settings.columns }, (_, number) => columnAt(number, beats, settings));
    const scale = [[0, settings.low], [0.4, settings.mid], [0.8, settings.high]];
    return paintBy(settings, (height, angle) => {
      const across = settings.columns * mod(angle - TURNS_BY * time, TAU) / TAU, number = Math.floor(across);
      const { level, caps } = columns[number], colour = [3, 0, 9];
      const inside = 1 - rise(Math.abs(across - number - 0.5), 0.25, 0.475);         // dark between the columns
      const filled = 1 - rise(height, level - 0.035, level + 0.035);
      const brighter = 0.45 + 0.55 * clamp(height / Math.max(level, 0.1), 0, 1);     // towards the top of the column
      addTo(colour, ramp(scale, height), inside * filled * brighter);
      for (const { at, light } of caps) addTo(colour, settings.cap, inside * light * bell(height - at, CAP));
      return colour;
    });
  },
};
const TURNS_BY = 0.22;                // all of it goes slowly round the tree: so much of an angle a second

const CAP = 0.025;                    // how thick a cap is, as a share of the tree
const HANGS = 3;                      // beats it can be seen
/** How high a column is now, 0 to 1, and the caps that hang over it, each { at, light }. */
function columnAt(number, beats, { seed }) {
  let level = 0.05;
  const caps = [];
  for (const { number: beat, age } of trail(beats, 1, 8)) {
    const loud = (0.3 + 0.7 * chanceOf(seed + 97 * number + 1009 * beat)) * accent(beat);
    const jump = rise(age, 0, 0.2) * decay(Math.max(0, age - 0.4), 1 / 1.5);          // up at once, held, then falling
    level = Math.max(level, loud * jump);
    const light = loud ** 1.5 * comeAndGo(age - 0.08, HANGS - 0.08, 0.35, 1.8);
    const sunk = 0.07 * Math.max(0, age - 0.5) ** 2;         // it sinks faster and faster
    if (light > 0) caps.push({ at: loud + 0.03 - sunk, light });
  }
  return { level, caps };
}
/** The first beat of four is the loudest, the third the quietest. */
function accent(beat) {
  if (mod(beat, 4) === 0) return 1.05;
  return mod(beat, 2) ? 0.85 : 0.65;
}
