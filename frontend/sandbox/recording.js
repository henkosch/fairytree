/* Some seconds of an effect from a box, all at once: for measuring it. The
 * numbers are worked out from the pictures, by the page; what the code says
 * about itself does not count. */
import { placesOf } from '../../effects/engine/draw.js';
import { flashWatcher, pictureOf } from '../../effects/engine/flashing.js';
import { FPS } from './box.js';

const BATCH = 15;
const WORK_MS = 8; // so long we work before the page gets its turn
const rest = () => new Promise(resolve => setTimeout(resolve));

/** Resolves to { frames: [Uint8Array], ms }, one after the other from second `from` on. */
export async function record(box, params, { from = 0, seconds, told = () => {} }) {
  const pictures = [];
  const count = Math.round(seconds * FPS);
  const size = 3 * box.leds.reduce((sum, n) => sum + n, 0);
  const first = Math.round(from * FPS);
  let spent = 0;
  while (pictures.length < count) {
    const some = Math.min(BATCH, count - pictures.length);
    const { frames, ms } = await box.frames(first + pictures.length, some, params);
    for (let k = 0; k < some; k++) pictures.push(frames.subarray(k * size, (k + 1) * size));
    spent += ms * some;
    told(pictures.length / count);
  }
  return { frames: pictures, ms: spent / count };
}
/** Whether a recording flashes, by the same rule as every other effect. `layout` is that of the tree it was made
 * for (`box.layout`), which need not be the one on the screen. */
export async function flashes({ frames }, layout) {
  const places = placesOf(layout);
  const leds = places.map(string => string.length);
  const watch = flashWatcher(places);
  let since = performance.now();
  for (const [number, frame] of frames.entries()) {
    if (watch(pictureOf(frame, leds), number).score >= 1) return true;
    if (performance.now() - since > WORK_MS) {
      await rest();
      since = performance.now();
    }
  }
  return false;
}
