/* Whether beats make a rhythm. Speech is full of strokes, too, and so is a kitchen; but
 * only music does again and again what it has just done. Two signs of that, one is enough:
 *
 *   after a beat, two, or a whole bar the same strokes come once more, however uneven they
 *   are among themselves
 *   the few strokes of a slow song all fall on one even count
 */
const SHORTEST_S = 0.3; // after so long at the soonest, and at the latest, it begins again
const LONGEST_S = 3;
const OFF_S = 0.05; // a stroke that comes so much too early or too late is another one
const SAME = 0.7; // so many of them have to come again
/** Of a few beats some come again by chance, so more is asked. */
const OF_FEW = 1.5;
const FEWEST = 7;

const COUNT_S = [0.3, 1.5]; // between two strokes of an even count
const FINER = 1.01; // from one count that is tried to the next
const EVEN = 0.95; // 1 if they all fall right on it
const FEW = { least: 6, most: 20 }; // more of them are no slow song

/** How much a beat says: strong and deep ones carry the rhythm, a rattle between them does not. */
const weightOf = ({ strength, high }) => strength * Math.max(0.1, 1 - high);

/** Which share of the beats comes again after `pause_s`, 0 to 1. */
function shareAfter(pause_s, beats, oldest_s) {
  let all = 0;
  let again = 0;
  for (const beat of beats) {
    const wanted = beat.age + pause_s;
    // Nobody remembers what was before the oldest one.
    if (wanted > oldest_s + OFF_S) continue;
    const weight = weightOf(beat);
    const off = Math.min(...beats.map(({ age }) => Math.abs(age - wanted)));
    all += weight;
    again += weight * Math.max(0, 1 - off / OFF_S);
  }
  return all ? again / all : 0;
}
/** How much of these beats is a repetition, 0 to 1. */
function repetitionOf(beats) {
  const oldest_s = beats[0].age;
  // For what is longer than half of what is remembered there is nothing to compare it with.
  const longest = Math.min(LONGEST_S, oldest_s / 2);
  // Whatever it is, it lies between one of the last beats and one before it.
  const pauses = beats.slice(-4).flatMap(({ age }) => beats.map(before => before.age - age));
  const possible = pauses.filter(pause => pause >= SHORTEST_S && pause <= longest);
  return Math.max(0, ...possible.map(pause => shareAfter(pause, beats, oldest_s)));
}
/** How well all of them fall on one even count, 0 to 1. */
function evennessOf(beats) {
  let best = 0;
  for (let count_s = COUNT_S[0]; count_s < COUNT_S[1]; count_s *= FINER) {
    // Each beat is the hand of a clock that goes round once in a count. If all of them point the same way, that is it.
    const angles = beats.map(({ age }) => (2 * Math.PI * age) / count_s);
    const across = angles.reduce((sum, angle) => sum + Math.cos(angle), 0);
    const up = angles.reduce((sum, angle) => sum + Math.sin(angle), 0);
    best = Math.max(best, Math.hypot(across, up) / beats.length);
  }
  return best;
}
/** `beats` are those of the last seconds, the oldest first, as moments.js has them. */
export const isRhythm = beats =>
  (beats.length >= FEWEST && repetitionOf(beats) > SAME + OF_FEW / beats.length) ||
  (beats.length >= FEW.least && beats.length <= FEW.most && evennessOf(beats) > EVEN);
