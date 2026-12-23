/* Pictures as the player has them, an [r, g, b] for every LED, and one of them
 * turning into another. */
const BLACK = [0, 0, 0];

/** 0..1 to 0..1, beginning and ending slowly. */
export function smooth(share) {
  const w = Math.min(1, Math.max(0, share));
  return w * w * (3 - 2 * w);
}
/** From bytes: r, g, b of each LED. */
export const coloursOf = rgb => (
  Array.from({ length: rgb.length / 3 }, (_, i) => [rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]])
);
const mix = (a, b, w) => Math.round(a + (b - a) * w);
/** One picture turning into another, for as many LEDs as the longer one has. */
export function blend(from, to, w) {
  return Array.from({ length: Math.max(from.length, to.length) }, (_, i) => {
    const was = from[i] || BLACK;
    return (to[i] || BLACK).map((v, c) => mix(was[c], v, w));
  });
}
