/* What a microphone has heard in the last seconds, put together from its pieces (sound.js).
 * The processes that play on the strings have it, every page that shows the tree, and whoever
 * listens. While no pieces come the made-up rhythm (rhythm.js) takes the place of the
 * microphone, and one glides into the other: `shareAt` says how much is heard by then.
 *
 * Nothing in here depends on when it is asked, so all who got the same pieces show the same.
 */
import { clamp } from '../../../shared/math/math.js';
import { smooth } from '../../../shared/math/curves.js';
import { BEATS_KEPT_S, LASTS_S, REMEMBERS_S, SILENCE, soundAt } from './sound.js';

export const SILENT_S = 1.5; // so long without a piece, and there is no microphone any more
const GLIDES_S = 1; // from the made-up rhythm to what is heard, and back
const SINKS_S = 0.4; // so slowly it gets quiet when no piece comes
/** So long everything is kept: also for somebody who shows it a little later than it comes. */
export const KEPT_S = BEATS_KEPT_S + 2;

const LOUDNESSES = ['level', 'bass', 'middle', 'treble', 'swell'];
/** The last piece, when it is over and none has followed. */
function sunk(piece, seconds) {
  const left = Math.exp(-seconds / SINKS_S);
  const softer = LOUDNESSES.map(name => [name, left * piece[name]]);
  return {
    ...piece,
    ...Object.fromEntries(softer),
    pitches: piece.pitches.map(loud => left * loud),
    flow: piece.flow + LASTS_S * piece.level,
  };
}

/** Of a list in the order of `at` the latest one that is not after this moment. */
function latestAt(list, moment) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const half = (low + high) >> 1;
    if (list[half].at <= moment) low = half + 1;
    else high = half;
  }
  return list[low - 1];
}

/** All times are seconds on one clock, whichever that is. */
export function openHeard() {
  let pieces = [];
  let beats = [];
  let since = Infinity; // when the first piece came after a time without any
  let spokeAt = -Infinity; // the last one

  /** 0 to 1, evenly. */
  const share = moment => clamp(Math.min(moment - since, spokeAt + SILENT_S + GLIDES_S - moment) / GLIDES_S, 0, 1);

  function note(piece) {
    if (piece.at - spokeAt > SILENT_S) since = piece.at - GLIDES_S * share(piece.at);
    spokeAt = piece.at;
    pieces.push(piece);
    const { beat } = piece;
    // In its first moments a beat may still turn out stronger.
    if (beat && beat.number === beats.at(-1)?.number) beats[beats.length - 1] = beat;
    else if (beat) beats.push(beat);
  }
  function pieceAt(moment) {
    const piece = latestAt(pieces, moment + 1e-6);
    if (!piece) return { ...SILENCE, flow: pieces[0]?.flow ?? 0 };
    const over_s = moment - piece.at - LASTS_S;
    return over_s > 0 ? sunk(piece, over_s) : piece;
  }
  return {
    /** Pieces in their order. One that is here already is left out. */
    add(some) {
      const latest = () => pieces.at(-1)?.at ?? -Infinity;
      for (const piece of some) if (piece.at > latest()) note(piece);
      if (!pieces.length || pieces[0].at > latest() - 2 * KEPT_S) return;
      pieces = pieces.filter(({ at }) => at >= latest() - KEPT_S);
      beats = beats.filter(({ at }) => at >= latest() - KEPT_S);
    },
    /** From this moment on nobody listens any more. */
    end(moment) {
      spokeAt = Math.min(spokeAt, moment - SILENT_S);
    },
    /** How much of the microphone there is in a moment, 0 to 1. */
    shareAt: moment => smooth(share(moment)),
    /** The sound of a moment, for an effect (sound.js). */
    at: moment =>
      soundAt(moment, {
        pieceAt: when => (moment - when <= REMEMBERS_S ? pieceAt(when) : pieceAt(-Infinity)),
        beats: beats.filter(({ at }) => at <= moment && at > moment - BEATS_KEPT_S),
      }),
    /** The pieces after a moment, for somebody who has all before. */
    after: moment => pieces.filter(({ at }) => at > moment),
  };
}
