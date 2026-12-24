/* Numbers that tell how an effect looks without looking. A frame here is one row
 * of numbers: r, g, b of the first LED, of the second, and so on. For the tools
 * (tools/lib/measure.js), the tests, and the check in the effect editor.
 */

/** The share of the light that is elsewhere `apart` frames later, 0..1. */
export function movement(frames, apart, every = 1) {
  let moved = 0;
  let pairs = 0;
  for (let k = 0; k + apart < frames.length; k += every, pairs++) {
    const a = frames[k];
    const b = frames[k + apart];
    let off = 0;
    let sum = 0;
    for (let j = 0; j < a.length; j++) {
      off += Math.abs(a[j] - b[j]);
      sum += a[j] + b[j];
    }
    moved += sum ? off / sum : 0;
  }
  return moved / pairs;
}

/** How dark the darkest quarter of the LEDs is against the brightest: 0 all alike, 1 black against light. */
export function contrast(frames) {
  let total = 0;
  for (const f of frames) {
    const levels = [];
    for (let j = 0; j < f.length; j += 3) levels.push(Math.max(f[j], f[j + 1], f[j + 2]));
    levels.sort((a, b) => a - b);
    const bright = levels[levels.length - 1];
    total += bright ? 1 - levels[levels.length >> 2] / bright : 0;
  }
  return total / frames.length;
}

/** The average number, 0..255. */
export const light = frames => frames.reduce((a, f) => a + f.reduce((b, v) => b + v, 0) / f.length, 0) / frames.length;

/** LED colours that jump away and back within four frames. */
export function flips(frames) {
  let count = 0;
  for (let k = 1; k < frames.length - 4; k++)
    for (let j = 0; j < frames[k].length; j++) {
      const a = frames[k - 1][j];
      const b = frames[k][j];
      const hi = Math.max(a, b);
      if (Math.abs(a - b) < 4 || Math.min(a, b) >= 0.5 * hi) continue;
      for (let q = 1; q <= 3; q++) {
        const z = frames[k + q][j];
        if ((z - b) * (b - a) < 0 && Math.abs(z - a) <= 0.35 * hi) {
          count++;
          break;
        }
      }
    }
  return count;
}
