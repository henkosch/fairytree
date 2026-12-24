/* A made-up rhythm, for effects that move to sound while no microphone listens: on the tree,
 * in the videos of the cards, in the effect editor. Nobody hears it. It is a function of the
 * time alone, so every string and every screen has the same.
 *
 * A song of four phrases, again and again. In each the drums play, then the bass goes and bells
 * ring softly, then a snare drives it on, faster and louder, and a fill leads to the next
 * phrase. No two are alike: here the drums play longer, there the bells. And it breathes: one
 * phrase begins a little faster and the next one a little slower than 110 beats a minute.
 */
import { TAU } from '../../../shared/math/math.js';
import { bell, rise } from '../../../shared/math/curves.js';
import { chanceOf } from '../../../shared/math/random.js';
import { BEATS_KEPT_S, PITCHES, soundAt } from './sound.js';

const BPM = 110;
const BEAT_S = 60 / BPM;
const PHRASE = 32; // beats
/** The beats of each phrase at which its calm part and the drive begin; and every how many
 * beats the snare takes the place of the drum. */
const PHRASES = [
  { calm: 16, drives: 24, snare: 2 },
  { calm: 20, drives: 24, snare: 4 },
  { calm: 8, drives: 22, snare: 4 },
  { calm: 24, drives: 27, snare: 2 },
];
const SONG = PHRASES.length * PHRASE;
const PIECES_A_BEAT = 27; // about 50 a second, as a microphone device sends them
const PIECES = SONG * PIECES_A_BEAT;
const PIECE_S = BEAT_S / PIECES_A_BEAT;
const BREATH = 0.35; // beats that it is ahead in the middle of one phrase, and behind in that of the next
/** The second of the song at which a beat is played. */
const secondOf = beat => BEAT_S * (beat - BREATH * Math.sin((TAU * beat) / (2 * PHRASE)));

/** What plays: `high` is where its pitch is, from 0 for the deepest to 1, `wide` how much around that sounds, too, and
 * `fades` in how many seconds. */
const DRUM = { high: 0, wide: 0.17, fades: 0.2 };
const BASS = { high: 0.08, wide: 0.14, fades: 0.25 };
const SNARE = { high: 0.7, wide: 0.24, fades: 0.15 };
const RATTLE = { high: 1, wide: 0.16, fades: 0.1 };
const NOTE = { wide: 0.1, fades: 0.35 };
const BELL = { wide: 0.12, fades: 0.8 };

/** What is struck between two beats is no stronger: an effect may have the whole tree light up at a strong one, and more
 * than two of them in a second would flash. */
const WEAK = 0.4;
/** The last beat of a phrase: strokes that run down from the snare to the drum with which the next one begins. */
const fill = beat => [0, 0.25, 0.5, 0.75].map(later => ({
  ...SNARE, high: 0.9 - later, beat: beat + later, loud: later ? WEAK : 0.8, strikes: later !== 0.25,
}));
/** What is played from a beat of the song to the next: { beat, loud, strikes, ...what plays }. What `strikes` is heard
 * as a beat. */
function playedAt(beat) {
  const { calm, drives, snare } = PHRASES[Math.floor(beat / PHRASE)];
  const inPhrase = beat % PHRASE;
  const chance = chanceOf(beat);
  const melody = { loud: 0.5 + 0.35 * chance, high: 0.25 + 0.55 * chanceOf(beat + 500) };
  const note = { ...NOTE, ...melody, beat: beat + (chance < 0.5 ? 0 : 0.5) };
  if (inPhrase === PHRASE - 1) return fill(beat);
  if (inPhrase >= drives) {
    const share = (inPhrase - drives) / (PHRASE - drives);
    const loud = 0.45 + 0.5 * share;
    const strokes = share < 0.5 ? [0] : [0, 0.5];
    return [note, ...strokes.map(later => ({ ...SNARE, beat: beat + later, loud: later ? Math.min(loud / 2, WEAK) : loud, strikes: true }))];
  }
  if (inPhrase >= calm) return beat % 2 ? [note] : [{ ...BELL, ...melody, beat, strikes: true }];
  const isSnare = beat % snare === snare - 1;
  return [
    { ...DRUM, beat, loud: inPhrase === 0 ? 1 : 0.7 + 0.15 * chance, strikes: !isSnare },
    { ...BASS, beat: beat + 0.5, loud: 0.55 },
    ...(isSnare ? [{ ...SNARE, beat, loud: 0.7, strikes: true }] : []),
    { ...RATTLE, beat: beat + 0.5, loud: WEAK, strikes: beat % 4 === 3 },
    note,
  ];
}

const HEARD_S = 3; // after that nothing is left of a stroke
/** How loud each pitch is in every piece of the song. */
function loudnesses(played) {
  const song = Array.from({ length: PIECES }, () => Array(PITCHES).fill(0));
  for (const { beat, loud, high, wide, fades } of played) {
    const shares = song[0].map((_, pitch) => loud * bell(high - pitch / (PITCHES - 1), wide));
    const at = secondOf(beat);
    const first = Math.ceil(at / PIECE_S - 1e-9);
    for (let i = first; (i - first) * PIECE_S < HEARD_S; i++) {
      const left = Math.exp((at - i * PIECE_S) / fades);
      const pitches = song[i % PIECES]; // the end of the song goes on into the next one
      shares.forEach((share, pitch) => (pitches[pitch] = Math.max(pitches[pitch], left * share)));
    }
  }
  return song;
}

const SWELLS_S = 0.6;
const CALMS_S = 1.4;
/** The pieces of the whole song (sound.js), and its beats, `at` in its seconds; `flow` is that of all of it. */
function compose() {
  const played = Array.from({ length: SONG }, (_, beat) => playedAt(beat)).flat();
  const beats = played
    .filter(({ strikes }) => strikes)
    .map(({ beat, loud, high }, number) => ({ number, at: secondOf(beat), strength: loud, high }));
  const parts = loudnesses(played).map(pitches => {
    const [bass, middle, treble] = [pitches[0], Math.max(pitches[2], pitches[3]), pitches[5]];
    return { level: Math.min(1, bass + 0.85 * middle + 0.3 * treble), bass, middle, treble, pitches };
  });

  let swell = 0;
  const follow = level => (swell += (level - swell) * (1 - Math.exp(-PIECE_S / (level > swell ? SWELLS_S : CALMS_S))));
  // Once in vain: the song begins as loud as it ends.
  for (const { level } of parts) follow(level);
  let flow = 0;
  const pieces = parts.map((part, i) => {
    const piece = { at: i * PIECE_S, ...part, swell: follow(part.level), flow };
    flow += PIECE_S * part.level;
    return piece;
  });
  return { pieces, beats, flow };
}
let song = null; // worked out when it is needed for the first time

export const SONG_S = SONG * BEAT_S;
/** The number of the song at a moment. It has been going on before an effect begins, and nothing is ever below 0. */
const songAt = moment => Math.floor(moment / SONG_S);
const BEFORE = 1; // songs

/** The piece number `i`, counted over all songs. The last ones are kept: an effect asks for many, and again and again. */
const kept = new Map();
function pieceNumber(i) {
  if (!kept.has(i)) {
    if (kept.size > 1000) kept.clear();
    const round = Math.floor(i / PIECES);
    const piece = song.pieces[i - round * PIECES];
    kept.set(i, { ...piece, at: piece.at + round * SONG_S, flow: piece.flow + (round + BEFORE) * song.flow });
  }
  return kept.get(i);
}
/** Those of a song that are not over at a moment. */
function beatsOf(round, moment) {
  const first = (round + BEFORE) * song.beats.length;
  return song.beats
    .map(beat => ({ ...beat, number: first + beat.number, at: beat.at + round * SONG_S }))
    .filter(({ at }) => at <= moment && at > moment - BEATS_KEPT_S);
}

let last = null; // the sound that was asked for last: every string asks for the same one
/** The sound of a second, for an effect (sound.js). */
export function madeUpSound(second) {
  if (last?.second === second) return last.sound;
  song ??= compose();
  const round = songAt(second);
  const sound = soundAt(second, {
    pieceAt: moment => pieceNumber(Math.floor(moment / PIECE_S + 1e-6)),
    beats: [...beatsOf(round - 1, second), ...beatsOf(round, second)],
  });
  last = { second, sound };
  return sound;
}
