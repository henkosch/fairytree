/* Two small sums about the LEDs of a string, for the scan's process (scan/worker) and for the server itself, which must
 * not load what is heavy for them. */

/** How many lights a video must have read to say anything about the map: two rows
 * of four at least, for the two ends of the cone. Of a long string a few may all
 * be mistaken; a short one has no more to give. */
export const enoughRead = leds => Math.min(12, Math.max(8, 0.4 * leds));

/** The mean of one axis (0 is x) of a list x, y, z, x, y, z ... */
export function meanOf(X, axis) {
  let total = 0;
  for (let i = axis; i < X.length; i += 3) total += X[i];
  return total / (X.length / 3);
}

/** How many times the strings go round, on average; below 0 clockwise, seen from above. X: x, y, z of every LED. */
export function turnsOf(X, sizes) {
  const middleX = meanOf(X, 0), middleY = meanOf(X, 1);
  let angle = 0, first = 0;
  for (const count of sizes) {
    for (let led = first + 1; led < first + count; led++) {
      const here = 3 * led, before = here - 3;
      const [x0, y0, x1, y1] = [X[before] - middleX, X[before + 1] - middleY, X[here] - middleX, X[here + 1] - middleY];
      angle += Math.atan2(x0 * y1 - y0 * x1, x0 * x1 + y0 * y1);
    }
    first += count;
  }
  return angle / (2 * Math.PI) / sizes.length;
}
