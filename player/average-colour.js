/* The colour of all LEDs together, over about the last second: what lights are left
 * with when the program ends, so that a restart at night is hardly noticed.
 */
const FRAMES = 20; // so many count

/** Returns { add(frame), colour() }: frames are bytes, r, g, b of every LED; the colour is [r, g, b], or null before
 * the first frame. If all LEDs show it they give as much light as the picture did. */
export function openAverageColour() {
  let average = null;
  return {
    add(frame) {
      const sums = [0, 0, 0];
      for (let i = 0; i < frame.length; i++) sums[i % 3] += frame[i];
      const now = sums.map(sum => (3 * sum) / frame.length);
      average = average?.map((value, i) => value + (now[i] - value) / FRAMES) ?? now;
    },
    colour: () => average?.map(Math.round) ?? null,
  };
}
