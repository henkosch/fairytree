/* Sound that nobody has recorded: a song with drums and bass, single clicks, noise,
 * something like speech. For the tests of what listens to music, and for pictures of
 * the effects that follow it (npm run sheet -- music-NAME). Each is a function of the
 * seconds since it began, that returns the sample of that moment, -1 to 1.
 */
export const RATE = 48000;
const TAU = 2 * Math.PI;

/** Noise that is the same every time. */
const hiss = time => {
  const x = Math.sin(Math.floor(time * RATE) * 12.9898) * 43758.5453;
  return 2 * (x - Math.floor(x)) - 1;
};
const fading = (age, fade) => (age < 0 ? 0 : Math.exp(-age / fade));
/** The seconds since the latest of strokes that come every `every` seconds, the first at `shift`. */
const since = (time, every, shift = 0) => (time < shift ? -1 : (time - shift) % every);

const kick = age => fading(age, 0.12) * Math.sin(TAU * (48 * age + 5 * (1 - fading(age, 0.03))));
const snare = (age, time) => fading(age, 0.07) * (0.6 * hiss(time) + 0.4 * Math.sin(TAU * 190 * age));
const hat = (age, time) => fading(age, 0.02) * (hiss(time) - hiss(time - 1 / RATE)) * 0.5;

/** A dance tune: a kick on every beat, a snare on every second, hats between, a bass line and chords. The chords
 * alone for the first four beats of every 32. */
export const song =
  ({ bpm = 120, loud = 0.5 } = {}) =>
  time => {
    const beat_s = 60 / bpm;
    const bar = Math.floor(time / (4 * beat_s));
    const isBreak = bar % 8 === 7;
    const note = [55, 55, 65.4, 49][bar % 4];
    const chord = [1, 1.26, 1.5].reduce((sum, up) => sum + Math.sin(TAU * 4 * note * up * time), 0) / 3;
    const drums = isBreak
      ? 0
      : 0.9 * kick(since(time, beat_s)) +
        0.6 * snare(since(time, 2 * beat_s, beat_s), time) +
        0.25 * hat(since(time, beat_s / 2, beat_s / 4), time);
    const bass = isBreak ? 0 : 0.3 * Math.sin(TAU * note * time) * fading(since(time, beat_s / 2, beat_s / 2), 0.15);
    return loud * (drums + bass + (0.1 + 0.05 * Math.sin(time)) * chord);
  };
/** A tick at every beat, and nothing else. */
export const clicks =
  ({ bpm = 120, loud = 0.5 } = {}) =>
  time =>
    loud * fading(since(time, 60 / bpm), 0.004) * Math.sin(TAU * 1500 * time);
export const silence = () => () => 0;
/** A fan, or a road. */
export const noise =
  ({ loud = 0.02 } = {}) =>
  time =>
    loud * hiss(time);
/** Somebody who talks: syllables at an uneven pace, with pauses for breath. */
export const speech =
  ({ loud = 0.2 } = {}) =>
  time => {
    const syllables = 4.1 * time + 0.35 * Math.sin(5.3 * time);
    const word = Math.sin(1.9 * time) + Math.sin(0.83 * time) > -0.7 ? 1 : 0;
    const opens = Math.max(0, Math.sin(TAU * syllables)) ** 0.7;
    const pitch = 125 * time + 1.1 * Math.sin(2.1 * time);
    const voice = [1, 2, 3, 4, 5, 6].reduce((sum, up) => sum + Math.sin(TAU * pitch * up) / up, 0) / 2.4;
    return loud * word * opens * voice;
  };

/** The samples from second `from` on. */
export const samplesOf = (sound, seconds, from = 0) =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => sound(from + i / RATE));

/** The bytes of a sound file (WAV, one channel, 16 bits), as Chrome wants it for a pretended microphone. */
export function wavOf(samples) {
  const bytes = Buffer.alloc(44 + 2 * samples.length);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + 2 * samples.length, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); // plain samples
  bytes.writeUInt16LE(1, 22); // channels
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(2 * RATE, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((sample, i) =>
    bytes.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, sample))), 44 + 2 * i),
  );
  return bytes;
}
