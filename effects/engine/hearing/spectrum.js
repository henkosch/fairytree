/* What is in a piece of sound: how strong each pitch is. A fast Fourier transform
 * after a soft window, as every analyser does it, but in plain code: so the tests
 * can hear the same as the page.
 */

/** For pieces of `size` samples, a power of two. Returns spectrum(samples): the strength of `size / 2` pitches, evenly
 * apart from 0 to half the sample rate; about 1 for a pure tone as loud as can be. The list is used again and again. */
export function openSpectrum(size) {
  const turn = (2 * Math.PI) / size;
  const fades = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(turn * i));
  const cosines = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos(turn * i));
  const sines = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin(turn * i));
  const places = mirrored(size);
  const real = new Float64Array(size);
  const imaginary = new Float64Array(size);
  const strengths = new Float64Array(size / 2);
  const whole = 4 / size; // the soft edges let half of it through, and each pitch is there twice

  function transform() {
    for (let half = 1; half < size; half *= 2) {
      const step = size / (2 * half);
      for (let begin = 0; begin < size; begin += 2 * half) {
        for (let k = 0; k < half; k++) {
          const low = begin + k;
          const high = low + half;
          const re = real[high] * cosines[k * step] - imaginary[high] * sines[k * step];
          const im = real[high] * sines[k * step] + imaginary[high] * cosines[k * step];
          real[high] = real[low] - re;
          imaginary[high] = imaginary[low] - im;
          real[low] += re;
          imaginary[low] += im;
        }
      }
    }
  }
  return samples => {
    for (let i = 0; i < size; i++) real[places[i]] = samples[i] * fades[i];
    imaginary.fill(0);
    transform();
    for (let i = 0; i < size / 2; i++) strengths[i] = whole * Math.hypot(real[i], imaginary[i]);
    return strengths;
  };
}

/** The order in which the transform wants the samples: each number with its bits the other way round. */
function mirrored(size) {
  const places = new Uint32Array(size);
  for (let i = 1; i < size; i++) places[i] = (places[i >> 1] >> 1) | (i & 1 ? size >> 1 : 0);
  return places;
}
