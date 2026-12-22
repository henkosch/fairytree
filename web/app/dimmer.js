/* The overall brightness, for the tree and for the picture of it.
 *
 * A plain division would leave a night effect at 10% with hardly any steps
 * between dark and its brightest light. So the lower the brightness, the less is
 * taken from the dim lights. Red, green and blue of an LED always shrink by the
 * same factor, so it keeps its colour.
 */
const GENTLE = 0.35;             // how much dim lights are spared: 0 not at all
/** How far a colour may be from the step the LED shows before it moves on. Half
 * would be plain rounding: then a colour between two steps trembles. */
const STAY = 0.8;

/** What becomes of an LED whose strongest colour is `top` (0..255): the factor for all three. */
export const factor = (top, level) => (level >= 1 || top <= 0 ? 1 : Math.min(1, level * (top / 255) ** (-GENTLE * (1 - level))));

/** For one string: takes its frames, returns them darker. The brightness glides to a new level. */
export function createDimmer(level = 1) {
  let from = level, to = level, began = 0, lasts = 0, last = null;
  const table = new Float64Array(256);
  let tableFor = null;
  const levelAt = t => {
    const w = lasts > 0 ? Math.min(1, Math.max(0, (t - began) / lasts)) : 1;
    return from + (to - from) * w * w * (3 - 2 * w);
  };
  return {
    /** Glides to `next` (0..1) within `over` seconds, from time `t` on. */
    set(next, over, t) { from = levelAt(t); to = next; began = t; lasts = over; },
    /** `frame` holds r, g, b for each LED. */
    dim(frame, t) {
      const now = levelAt(t);
      if (now >= 1) { last = null; return frame; }
      if (tableFor !== now) { for (let v = 0; v < 256; v++) table[v] = factor(v, now); tableFor = now; }
      const out = new Uint8Array(frame.length);
      for (let j = 0; j < frame.length; j += 3) {
        const by = table[Math.max(frame[j], frame[j + 1], frame[j + 2])];
        for (let c = j; c < j + 3; c++) {
          const v = frame[c] * by;
          out[c] = last && last.length === out.length && Math.abs(v - last[c]) < STAY ? last[c] : Math.round(v);
        }
      }
      last = out;
      return out;
    },
  };
}
