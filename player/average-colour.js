/* The colour of all LEDs together, over about the last second: what lights are left
 * with when the program ends, so that a restart at night is hardly noticed.
 */
const LASTS_S = 0.7;

/** Returns { add(frame, lasts_s), colour() }: frames are bytes, r, g, b of every LED; the colour is [r, g, b], or null before
 * the first frame. If all LEDs show it they give as much light as the picture did. */
export function openAverageColour() {
  let average = null;
  return {
    /** `lasts_s`: since the one before; in the dark only a few are sent. */
    add(frame, lasts_s) {
      const sums = [0, 0, 0];
      for (let i = 0; i < frame.length; i++) sums[i % 3] += frame[i];
      const now = sums.map(sum => (3 * sum) / frame.length);
      const share = 1 - Math.exp(-lasts_s / LASTS_S);
      average = average?.map((value, i) => value + (now[i] - value) * share) ?? now;
    },
    colour: () => average?.map(Math.round) ?? null,
  };
}
