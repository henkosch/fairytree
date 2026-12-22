/* What a block paints one layer on: the light of every LED of a string, and
 * how much the layer covers there, so layers can hide or reveal each other.
 */
import { strings, allLeds, onNewTree, wide } from '../lib/tree.js';

/** Some LEDs in the order of their height, to find those near a point quickly. */
class Shelf {
  constructor(leds) {
    this.leds = leds;
    this.order = leds.map((_, i) => i).sort((a, b) => leds[a][4] - leds[b][4]);
    this.heights = Float64Array.from(this.order, i => leds[i][4]);
  }
  /** Calls use(number of the LED, LED) for those from one height to another. */
  between(low, high, use) {
    let from = 0, to = this.heights.length;
    while (from < to) { const half = (from + to) >> 1; if (this.heights[half] < low) from = half + 1; else to = half; }
    for (let k = from; k < this.heights.length && this.heights[k] <= high; k++) { const i = this.order[k]; use(i, this.leds[i]); }
  }
}

const EDGE = Math.exp(-0.5 * 3.2 ** 2);
class Canvas {
  constructor(k) {
    this.leds = strings[k];
    /** The number of the string's first LED among all: `first + i` is a bulb's own number. */
    this.first = strings.slice(0, k).reduce((a, s) => a + s.length, 0);
    /** r, g, b (255 is full light; more is allowed) and cover (0..1) of each LED. */
    this.light = new Float64Array(4 * this.leds.length);
    this.shelf = new Shelf(this.leds);
  }
  clear() { this.light.fill(0); return this; }
  /** Adds light of a colour to an LED; `cover` is how much it hides what is below. */
  add(i, tint, power, cover = power) {
    const px = this.light, at = 4 * i;
    px[at] += tint[0] * power; px[at + 1] += tint[1] * power; px[at + 2] += tint[2] * power; px[at + 3] += cover;
  }
  /** Adds a soft ball of light at a point of the room; it ends at nothing. */
  ball([x, y, z], size, tint, power = 1) {
    if (power <= 0.002) return;
    const w = wide(size), reach = 3.2 * w, k = -0.5 / (w * w);
    this.shelf.between(z - reach, z + reach, (i, L) => {
      const d2 = (L[2] - x) ** 2 + (L[3] - y) ** 2 + (L[4] - z) ** 2;
      if (d2 < reach * reach) this.add(i, tint, power * (Math.exp(k * d2) - EDGE) / (1 - EDGE));
    });
  }
}

const canvases = new Map();
let everyLed = null;
onNewTree(() => { canvases.clear(); everyLed = null; });
/** The canvas of string n (1, 2, ...), blank. */
export function canvasOf(n) {
  if (!canvases.has(n)) canvases.set(n, new Canvas(n - 1));
  return canvases.get(n).clear();
}
/** The LEDs of all strings by height. */
export const wholeTree = () => (everyLed ??= new Shelf(allLeds));
