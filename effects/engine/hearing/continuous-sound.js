/* The pieces of sound (sound.js) that go to the lights and the screens. Now one microphone
 * listens and then another one, each with a clock of its own and with numbers and a `flow`
 * that begin anew. Here they become one line, in which nothing ever goes back: what moves with
 * the flow would jump. After a long silence nothing is left that could: then the next one keeps
 * its own numbers. So a page that listens and the tree that follows it show the same.
 */
import { KEPT_S } from './heard.js';
import { flowAfter } from './sound.js';

const round = value => Math.round(value * 1000) / 1000;

export function openContinuousSound() {
  let last = null; // the piece before, as it went on
  let listener = null; // whose it was
  let ahead = { flow: 0, number: 0 }; // so far the line is ahead of what this one counts

  const beatOf = ({ number, at, strength, high }, latest, late_s) => ({
    number: number + ahead.number, at: Math.min(latest, at + late_s), strength: round(strength), high: round(high),
  });
  /** The next piece of a listener, its times `late_s` later. `isOneLine`: it comes from a line like this one, as what
   * the tree hears does, and keeps its numbers. */
  return (from, piece, late_s, { isOneLine = false } = {}) => {
    const { beat } = piece;
    if (from !== listener) {
      listener = from;
      const since_s = last ? Math.max(0, piece.at + late_s - last.at) : Infinity;
      ahead = isOneLine || since_s > KEPT_S
        ? { flow: 0, number: 0 }
        : { flow: flowAfter(last, since_s) - piece.flow, number: (last.beat?.number ?? 0) - (beat?.number ?? 0) };
    }
    const at = Math.max(piece.at + late_s, last ? last.at + 1e-4 : -Infinity);
    last = {
      at,
      ...Object.fromEntries(['level', 'bass', 'middle', 'treble', 'swell'].map(name => [name, round(piece[name])])),
      pitches: piece.pitches.map(round),
      flow: round(piece.flow + ahead.flow),
      // One who has just begun to listen has heard none yet.
      beat: beat ? beatOf(beat, at, late_s) : (last?.beat ?? null),
    };
    return last;
  };
}
