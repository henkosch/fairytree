/* The sound of a moment, as an effect gets it: colors(time, settings, sound). It is the same
 * whether a microphone hears it (heard.js) or it is made up (rhythm.js). All of it is in the
 * measure of the room and of what is played (scale.js): 0 is silence, 1 what is loud here.
 *
 *   level                 how loud it is, all of it
 *   bass, middle, treble  the same for the deep, the middle and the high notes. They leap up and sink softly
 *   beat                  1 at a strong beat, less at a weak one, and dying away until the next
 *   swell                 how loud the song is: slow, for backgrounds, which must not pump with the beat
 *   beats                 those of the last eight seconds, the oldest first: { number, age, strength, high }. `number`
 *                         counts on for ever, `age` is in seconds, `strength` 0 to 1, `high` 0 for a deep drum and 1
 *                         for a rattle
 *   pitches               six loudnesses from the deepest to the highest pitch of what is played
 *   flow                  seconds that count only as much as it is loud: what moves by it runs with loud music
 *   ago(seconds)          { level, bass, middle, treble, swell, pitches, flow } of a moment ago, up to five seconds
 *
 * It is made of pieces, each a short bit of the sound: what is said above of one moment, `at` when that was, and
 * the latest `beat` by then: { number, at, strength, high }, or null. They are plain data and can be sent.
 */
export const PITCHES = 6;
export const REMEMBERS_S = 5;
export const BEATS_KEPT_S = 8;
/** A piece is followed by the next one within that time. If none comes, it gets quiet. */
export const LASTS_S = 0.25;
export const SINKS_S = 0.4; // then so slowly

export const SILENCE = {
  at: -Infinity, level: 0, bass: 0, middle: 0, treble: 0, swell: 0, pitches: Array(PITCHES).fill(0), flow: 0, beat: null,
};

/** What a microphone has heard when it begins to listen, as a run gets it (effect-host.js): no beat yet. The made-up
 * rhythm never is without one, so whoever tries an effect draws it to this, too. */
export const JUST_BEGUN = { pieces: [{ ...SILENCE, at: 0 }], moment: 0 };

const BEAT_FADES_S = 0.25;
const beatNow = beats => beats.reduce((most, { age, strength }) => Math.max(most, strength * Math.exp(-age / BEAT_FADES_S)), 0);

/** The `flow` so many seconds after a piece, while no other one has come. Whoever makes pieces goes by it, too: so it goes on
 * where it was, whenever the next one comes. */
export function flowAfter({ flow, level }, seconds) {
  const over_s = Math.max(0, seconds - LASTS_S);
  return flow + level * (Math.min(LASTS_S, seconds) + SINKS_S * (1 - Math.exp(-over_s / SINKS_S)));
}

/** `pieceAt(moment)` is the piece of a moment, `beats` those of the last seconds, as in a piece. */
export function soundAt(moment, { pieceAt, beats }) {
  const { at, flow, ...piece } = pieceAt(moment);
  const aged = beats.map(({ number, at: struckAt, strength, high }) => ({ number, age: moment - struckAt, strength, high }));
  return {
    ...piece,
    flow: flowAfter({ flow, level: piece.level }, moment - at),
    beat: beatNow(aged),
    beats: aged,
    ago: seconds => pieceAt(moment - seconds),
  };
}
