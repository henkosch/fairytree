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
/** Several people at a table: syllables of all lengths, words, pauses, and a cup now and then. As the like of it is never
 * even, neither is this. */
export const chatter = ({ loud = 0.2 } = {}) => {
  const chance = seed => {
    const x = Math.sin(seed * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  let number = 0;
  let began = 0;
  let lasts = 0;
  let pitch = 120;
  let turned = 0;
  let last = 0;
  return time => {
    if (time > began + lasts) {
      number++;
      began = time;
      lasts = 0.09 + 0.22 * chance(number) + (chance(number + 0.5) < 0.2 ? 0.7 * chance(number + 0.7) : 0);
      pitch = 95 + 130 * chance(number + 0.3);
    }
    const age = time - began;
    turned += pitch * (time - last);
    last = time;
    const opens = Math.min(1, age / 0.02) * Math.exp(-age / (0.05 + 0.1 * chance(number + 0.9)));
    const voice = [1, 2, 3, 4, 5, 6, 9].reduce((sum, up) => sum + Math.sin(TAU * turned * up) / up, 0) / 2.4;
    return loud * opens * (0.4 + 0.6 * chance(number + 0.1)) * (0.85 * voice + 0.15 * hiss(time));
  };
};
/** A cooker hood, a lorry in front of the house: noise mostly below `hertz`, on average `level_db` below as loud as can be.
 * It goes on from where it was, so it has to be asked for one moment after the other. */
export const rumble = ({ hertz = 120, level_db = -40 } = {}) => {
  const follows = 1 - Math.exp((-TAU * hertz) / RATE);
  const poles = [0, 0, 0, 0];
  let power = 0; // on average, so far
  return time => {
    poles.reduce((from, now, i) => (poles[i] = now + (from - now) * follows), hiss(time));
    const heard = poles.at(-1);
    power = Math.max(power, 1e-9) + (heard ** 2 - power) / (time * RATE + 1000);
    return (10 ** (level_db / 20) * heard) / Math.sqrt(power);
  };
};
/** Pink noise: as strong in every octave, as rain or a waterfall. (Paul Kellet's filter, musicdsp.org) */
export const rain = ({ level_db = -40 } = {}) => {
  let slow = 0;
  let middle = 0;
  let quick = 0;
  return time => {
    const white = hiss(time);
    slow = 0.99765 * slow + white * 0.099046;
    middle = 0.963 * middle + white * 0.2965164;
    quick = 0.57 * quick + white * 1.0526913;
    return 10 ** (level_db / 20) * 0.6 * (slow + middle + quick + white * 0.1848);
  };
};
/** A slow song: a soft drum on the first and the third of four beats, a softer one between, and chords that swell. */
export const ballad =
  ({ bpm = 70, loud = 0.4 } = {}) =>
  time => {
    const beat_s = 60 / bpm;
    const bar = Math.floor(time / (4 * beat_s));
    const note = [55, 49, 61.7, 41.2][bar % 4];
    const swells = 0.6 + 0.4 * Math.sin((TAU * time) / (4 * beat_s));
    const chord = [2, 2.5, 3, 4].reduce((sum, up) => sum + Math.sin(TAU * note * up * time), 0) / 4;
    const drum = 0.5 * kick(since(time, 2 * beat_s)) + 0.25 * snare(since(time, 2 * beat_s, beat_s), time);
    return loud * (drum + 0.25 * Math.sin(TAU * note * time) + 0.35 * swells * chord);
  };
/** A Christmas song without a drum: a melody of bells, a soft bass on every second beat, and chords that hold. */
export const carol =
  ({ bpm = 100, loud = 0.4 } = {}) =>
  time => {
    const beat_s = 60 / bpm;
    const note_s = beat_s / 2;
    const number = Math.floor(time / note_s);
    const pitch = 392 * 2 ** ([0, 4, 7, 12, 9, 7, 4, 5, 2, 7, 11, 14, 12, 7, 4, 0][number % 16] / 12);
    const age = since(time, note_s);
    const bell = [1, 2, 3, 5.4, 8.2].reduce((sum, up) => sum + fading(age, 0.3 / up) * Math.sin(TAU * pitch * up * age) / up, 0) / 2;
    const deep = [98, 65.4, 73.4, 98][Math.floor(time / (4 * beat_s)) % 4];
    const bass = fading(since(time, 2 * beat_s), 0.4) * Math.sin(TAU * deep * time);
    const chord = [2, 2.5, 3].reduce((sum, up) => sum + Math.sin(TAU * deep * up * time), 0) / 3;
    const accent = [1, 0.4, 0.7, 0.5][number % 4];
    return loud * (0.6 * accent * bell + 0.35 * bass + 0.05 * chord);
  };
/** Somebody at home in the next room: now and then slippers shuffle for a moment, something is put down. Up to 15 dB above
 * a room as inRoom() makes it. */
export const rustling =
  ({ loud = 0.0013 } = {}) =>
  time => {
    const step = Math.floor(time / 1.7);
    const age = time - 1.7 * step - 1.2 * Math.abs(hiss(step / 97));
    const isThud = step % 4 === 3;
    const shuffles = age > 0 && age < 0.35 ? Math.sin((Math.PI * age) / 0.35) ** 2 * hiss(time) : 0;
    return loud * (isThud ? 3 * fading(age, 0.05) * Math.sin(TAU * 90 * age) : 1.5 * shuffles);
  };
/** Dense and loud, as pop is made: something sounds in every pitch all the time, each a little louder and softer in its
 * own pace, and the drums hardly stand out of it. */
export const wall =
  ({ bpm = 120, loud = 0.5 } = {}) =>
  time => {
    const voices = [55, 110, 185, 330, 590, 1050, 1900, 3400, 6000, 9000];
    const sum = voices.reduce((all, hz, i) => {
      const beats = time * (0.7 + 0.13 * i) + 0.4 * i;
      const swings = 10 ** (0.35 * (Math.sin(TAU * beats) - 1)); // by 14 dB
      return all + (swings * Math.sin(TAU * hz * time)) / (1 + 0.4 * i);
    }, 0);
    return loud * (0.3 * sum + 0.3 * kick(since(time, 60 / bpm)));
  };
/** A sound in a room that is never quite silent: as a microphone hears it that is `level_db` below as loud as can be. */
export const inRoom = (sound, { level_db = -62 } = {}) => {
  const room = rain({ level_db });
  return time => sound(time) + room(time);
};
/** A sound as the small loudspeaker of a phone plays it: hardly anything below `hertz`. It has to be asked for one moment
 * after the other. (Two high passes of the second order, robert bristow-johnson's cookbook.) */
export const throughPhone = (sound, { hertz = 300 } = {}) => {
  const turn = (TAU * hertz) / RATE;
  const alpha = Math.sin(turn) / Math.SQRT2;
  const [a0, a1, a2] = [1 + alpha, -2 * Math.cos(turn), 1 - alpha];
  const b = (1 + Math.cos(turn)) / 2;
  const highPass = () => {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return x => {
      const y = (b * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2) / a0;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    };
  };
  const first = highPass();
  const second = highPass();
  return time => second(first(sound(time)));
};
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
