/* The pieces of sound (sound.js) that go to the lights and the screens. Now one microphone
 * listens and then another one, each with a clock of its own and with numbers and a `flow`
 * that begin anew. Here they become one line, in which nothing ever goes back: what moves with
 * the flow would jump.
 */
const round = value => Math.round(value * 1000) / 1000;

export function openLine() {
  let last = null; // the piece before, as it went on
  let listener = null; // whose it was
  let ahead = { flow: 0, number: 0 }; // so far the line is ahead of what this one counts

  /** The next piece of a listener, its times `late_s` later. */
  return (from, piece, late_s) => {
    const { beat } = piece;
    if (from !== listener) {
      listener = from;
      ahead = { flow: (last?.flow ?? 0) - piece.flow, number: (last?.beat?.number ?? 0) - (beat?.number ?? 0) };
    }
    const at = Math.max(piece.at + late_s, last ? last.at + 1e-4 : -Infinity);
    last = {
      at,
      ...Object.fromEntries(['level', 'bass', 'middle', 'treble', 'swell'].map(name => [name, round(piece[name])])),
      pitches: piece.pitches.map(round),
      flow: round(piece.flow + ahead.flow),
      beat: beat && {
        number: beat.number + ahead.number, at: Math.min(at, beat.at + late_s), strength: round(beat.strength), high: round(beat.high),
      },
    };
    return last;
  };
}
