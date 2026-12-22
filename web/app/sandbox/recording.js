/* Some seconds of an effect from a box, all at once: for measuring it. The
 * numbers are worked out from the pictures, by the page; what the code says
 * about itself does not count. */
import { strings } from '../../effects/draw.js';
import { flashWatcher } from '../../shared/flashing.js';
import { FPS } from './box.js';

const BATCH = 15;
const rest = () => new Promise(r => setTimeout(r));

/** Resolves to { frames: [Uint8Array], ms }, one after the other from second `from` on. */
export async function record(box, params, { from = 0, seconds, told = () => {} }) {
  const frames = [], count = Math.round(seconds * FPS), size = 3 * box.leds.reduce((a, n) => a + n, 0);
  let spent = 0;
  for (let f = 0; f < count; f += BATCH) {
    const n = Math.min(BATCH, count - f), { frames: some, ms } = await box.frames(Math.round(from * FPS) + f, n, params);
    for (let k = 0; k < n; k++) frames.push(some.subarray(k * size, (k + 1) * size));
    spent += ms * n;
    told((f + n) / count);
  }
  return { frames, ms: spent / count };
}
/** Whether a recording flashes, by the same rule as every other effect. `places` are
 * those of the LEDs it was made for, if that is not the tree on the screen. */
export async function flashes({ frames }, leds, places = strings()) {
  const starts = leds.map((_, k) => leds.slice(0, k).reduce((a, n) => a + n, 0));
  const watch = flashWatcher(places);
  let since = performance.now();
  for (const [f, frame] of frames.entries()) {
    const picture = leds.map((n, k) => Array.from({ length: n }, (_, i) => frame.subarray(3 * (starts[k] + i), 3 * (starts[k] + i) + 3)));
    if (watch(picture, f).score >= 1) return true;
    if (performance.now() - since > 8) { await rest(); since = performance.now(); }
  }
  return false;
}
