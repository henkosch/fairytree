/* Numbers that tell how an effect looks without looking: used by
 * tools/check.js and the tests. A frame here is one row of numbers: r, g, b of
 * the first LED, of the second, and so on.
 */
import livingRoom from '../web/trees/living_room.js';
import naturalTree from '../web/trees/natural.js';

/** A tree from its name: 'living' is the scanned one, '3x100' is three strings
 * of 100 LEDs, '100+300' one of 100 and one of 300. */
export function treeOf(name) {
  if (name === 'living') return livingRoom;
  const leds = name.split('+').flatMap(part => {
    const [, strings = 1, each] = /^(?:(\d+)x)?(\d+)$/.exec(part) || [];
    if (!(strings > 0 && each > 0 && strings * each <= 10000)) throw new Error(`no such tree: ${name}; give for example 3x100, 100+300 or living`);
    return Array(+strings).fill(+each);
  });
  return naturalTree({ leds });
}

/** Whether every number of a frame is a whole one from 0 to 255, and all LEDs are there. */
export const proper = (frame, leds) => frame.length === 3 * leds && frame.every(v => Number.isInteger(v) && v >= 0 && v <= 255);

/** The share of the light that is elsewhere `apart` frames later, 0..1. */
export function movement(frames, apart, every = 1) {
  let moved = 0, pairs = 0;
  for (let k = 0; k + apart < frames.length; k += every, pairs++) {
    const a = frames[k], b = frames[k + apart];
    let off = 0, sum = 0;
    for (let j = 0; j < a.length; j++) { off += Math.abs(a[j] - b[j]); sum += a[j] + b[j]; }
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
      const a = frames[k - 1][j], b = frames[k][j], hi = Math.max(a, b);
      if (Math.abs(a - b) < 4 || Math.min(a, b) >= 0.5 * hi) continue;
      for (let q = 1; q <= 3; q++) {
        const z = frames[k + q][j];
        if ((z - b) * (b - a) < 0 && Math.abs(z - a) <= 0.35 * hi) { count++; break; }
      }
    }
  return count;
}

/** The most flashes of the whole tree in any second: it gets clearly brighter
 * and darker again, by a tenth of full light as the eye sees it. More than three
 * can harm people with photosensitive epilepsy. */
export function flashes(frames, fps) {
  const turns = [];
  let end = 0, up = true;
  frames.forEach((f, k) => {
    let sum = 0;
    for (let j = 0; j < f.length; j += 3) sum += 0.2126 * f[j] + 0.7152 * f[j + 1] + 0.0722 * f[j + 2];
    const level = sum / (f.length / 3) / 255;
    if (up ? level > end : level < end) end = level;
    else if (Math.abs(level - end) >= 0.1) { turns.push(k); up = !up; end = level; }
  });
  return Math.max(0, ...turns.map((from, k) => turns.slice(k).filter(at => at < from + fps).length)) / 2;
}

/** The deepest fall of an LED colour from one frame to the next, if it loses more than half: a light that is cut off. */
export function cut(frames) {
  let most = 0;
  for (let k = 1; k < frames.length; k++) frames[k].forEach((v, j) => { const before = frames[k - 1][j]; if (v < 0.5 * before) most = Math.max(most, before - v); });
  return most;
}
