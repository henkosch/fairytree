/* For what the music carries along: a drum is so loud that whatever moves by the `flow` of
 * this very moment would jerk at each one, and tremble a little from picture to picture. */

const OVER_S = 0.3;
const LOOKS = 29; // every hundredth of a second, as finely as the ear hears

/** The `flow` and the `swell` of so many seconds ago, each the average of a short while before that. */
export function carriedBy(sound, ago = 0) {
  let flow = 0;
  let swell = 0;
  for (let look = 0; look < LOOKS; look++) {
    const then = sound.ago(ago + (OVER_S * look) / LOOKS);
    flow += then.flow / LOOKS;
    swell += then.swell / LOOKS;
  }
  return { flow, swell };
}
