/* The beep by which a microphone hears how late a loudspeaker is: a tone that rises quickly. It can be found in noise,
 * and among its own echoes, to within a fraction of a millisecond, since it is like itself at one moment only.
 */
const FROM_HZ = 1200, TO_HZ = 4800, LONG_S = 0.12;
const FADE = 0.15;                       // so much of it at each end swells and dies away
/** The microphone's sound is made coarser first: that is quicker, and nothing of the beep is lost. */
const COARSE_HZ = 11000;
const STEPS = 2 * Math.PI;

const phaseAt = time_s => STEPS * (FROM_HZ + ((TO_HZ - FROM_HZ) * time_s) / (2 * LONG_S)) * time_s;
const loudnessAt = share => Math.sin((Math.PI / 2) * Math.min(1, share / FADE, (1 - share) / FADE));
function made(rate, wave) {
  const length = Math.round(LONG_S * rate);
  return Float32Array.from({ length }, (_, i) => loudnessAt((i + 0.5) / length) * wave(phaseAt(i / rate)));
}
/** Its samples, to be played. */
export const beep = rate => made(rate, Math.sin);

function coarser(samples, step) {
  const fewer = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < fewer.length; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += samples[i * step + j];
    fewer[i] = sum / step;
  }
  return fewer;
}
/** How much what begins at each sample is like the beep, however its wave lies. */
function likeness(samples, rate) {
  const waves = [Math.sin, Math.cos].map(wave => made(rate, wave));
  const length = Math.max(0, samples.length - waves[0].length);
  return Float32Array.from({ length }, (_, at) => Math.hypot(...waves.map(wave => {
    let sum = 0;
    for (let i = 0; i < wave.length; i++) sum += wave[i] * samples[at + i];
    return sum;
  })));
}

/** What it would be for the beep itself. */
const fullLikeness = rate => made(rate, Math.sin).reduce((sum, value) => sum + value ** 2, 0);

/** An echo comes after the beep itself, and may be louder: the first that is nearly as loud as the loudest counts. */
const NEARLY = 0.45;
/** So much more like the beep than the rest of the sound: else it is only noise. */
const CLEAR = 7;
/** When the beep begins in these samples, in seconds from the first one, and how loud it is, as a share of the loudest
 * there can be: { at_s, loudness }; null if it is not heard. */
export function findBeep(samples, rate) {
  const step = Math.max(1, Math.round(rate / COARSE_HZ));
  const like = likeness(coarser(samples, step), rate / step);
  if (!like.length) return null;
  const most = like.reduce((a, b) => Math.max(a, b)), usual = like.toSorted()[Math.floor(like.length / 2)];
  if (!(most > CLEAR * usual)) return null;
  let at = like.findIndex(value => value >= NEARLY * most);
  while (like[at + 1] > like[at]) at++;
  return { at_s: (at * step) / rate, loudness: most / fullLikeness(rate / step) };
}

/** The beeps of the same loudspeaker are to be equally late, up to this. */
const SAME_S = 0.01;
const mean = values => values.reduce((a, b) => a + b) / values.length;
/** How late and how loud a device is by its beeps, each { late_s, loudness }, or null for one that was not heard: null if
 * fewer than two of them agree. */
export function agreed(beeps) {
  const heard = beeps.filter(one => one !== null).sort((a, b) => a.late_s - b.late_s);
  const [middle = null] = heard.slice(Math.floor((heard.length - 1) / 2));
  const same = heard.filter(({ late_s }) => Math.abs(late_s - middle.late_s) <= SAME_S);
  if (same.length < 2) return null;
  return { late_s: mean(same.map(({ late_s }) => late_s)), loudness: mean(same.map(({ loudness }) => loudness)) };
}
