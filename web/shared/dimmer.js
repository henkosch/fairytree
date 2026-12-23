/* The overall brightness, for the tree and for the picture of it.
 *
 * A plain division would leave a night effect at 10% with hardly any steps
 * between dark and its brightest light. So the lower the brightness, the less is
 * taken from the dim lights. Red, green and blue of an LED always shrink by the
 * same factor, so it keeps its colour.
 */
const GENTLE = 0.35; // how much dim lights are spared: 0 not at all
/** How far a colour may be from the step the LED shows before it moves on. Half
 * would be plain rounding: then a colour between two steps trembles. */
const STAY = 0.8;
/** The lowest step is the difference between dark and light, so there it stays
 * even longer: it comes on from the one, and goes out below the other. */
const ON = 0.6;
const OUT = 0.15;

/** The step for a colour that should be `v`, after `before`. */
function step(v, before) {
  if (before === 0) return v < ON ? 0 : Math.max(1, Math.round(v));
  if (before === 1 && v < 1 + STAY) return v < OUT ? 0 : 1;
  return Math.abs(v - before) < STAY ? before : Math.round(v);
}

/** What becomes of an LED whose strongest colour is `top` (0..255): the factor for all three. */
export const factor = (top, level) =>
  level >= 1 || top <= 0 ? 1 : Math.min(1, level * (top / 255) ** (-GENTLE * (1 - level)));

/** For one string: takes its frames, returns them darker. The brightness glides to a new level. */
export function createDimmer(level = 1) {
  let from = level;
  let to = level;
  let began = 0;
  let lasts = 0;
  let last = null;
  const table = new Float64Array(256);
  let tableFor = null;
  const levelAt = t => {
    const w = lasts > 0 ? Math.min(1, Math.max(0, (t - began) / lasts)) : 1;
    return from + (to - from) * w * w * (3 - 2 * w);
  };
  return {
    /** Glides to `next` (0..1) within `over` seconds, from time `t` on. */
    set(next, over, t) {
      from = levelAt(t);
      to = next;
      began = t;
      lasts = over;
    },
    /** `frame` holds r, g, b for each LED. At full brightness it comes back as it is. */
    dim(frame, t) {
      const now = levelAt(t);
      if (now >= 1) {
        last = null;
        return frame;
      }
      if (tableFor !== now) {
        for (let v = 0; v < 256; v++) table[v] = factor(v, now);
        tableFor = now;
      }
      const out = new Uint8Array(frame.length);
      for (let j = 0; j < frame.length; j += 3) {
        const by = table[Math.max(frame[j], frame[j + 1], frame[j + 2])];
        for (let c = j; c < j + 3; c++) {
          out[c] = step(frame[c] * by, last && last.length === out.length ? last[c] : 0);
        }
      }
      last = out;
      return out;
    },
  };
}
