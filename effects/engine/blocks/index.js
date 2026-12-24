/* The building blocks of the effect lab, in the order the editor offers them.
 * A new block is a file here, a line below, and its texts in
 * shared/locales/<language>/lab.js.
 *
 * Every block: { id, blend, strength, settings, paint(time, settings, canvas) }.
 * `blend` and `strength` are what a new layer starts with. paint() adds the
 * block's light at a time (in seconds) to the canvas (canvas.js). Its `settings`
 * are the layer's, the colours as [r, g, b], and `alike`: how many layers of
 * this block there are. It depends on nothing else, and it is smooth over the
 * whole range of its settings: tests/lab.test.js tries them all.
 */
import background from './background.js';
import shimmer from './shimmer.js';
import bands from './bands.js';
import ribbon from './ribbon.js';
import curtains from './curtains.js';
import rings from './rings.js';
import waves from './waves.js';
import lights from './lights.js';
import candles from './candles.js';
import windows from './windows.js';
import fire from './fire.js';
import snow from './snow.js';
import stars from './stars.js';
import sparkle from './sparkle.js';
import beat from './beat.js';

export const BLOCKS = [
  background, shimmer, bands, ribbon, curtains, rings, waves, lights, candles, windows, fire, snow, stars, sparkle,
  beat,
];
