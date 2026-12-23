/* What the bars of a meter do: they leap with the sound and sink by themselves. And what is
 * to be said of it, so that three states can be told apart: 'nothing' arrives, it arrives
 * and is 'quiet', or it 'hears' something. No screen and no clock here.
 */
export const BARS = 8;
const LEAST = 0.06; // so high they are in silence: one sees that something arrives
const SINKS = 1.6; // of the whole height in a second
const CALM_S = 0.6; // with less motion they follow so slowly
const SILENT_S = 1; // so long without a word, and nothing arrives
const LOUD_S = 1.5; // so long after a sound it is said that there is one
const LOUD = 0.15; // from there on it is one, where nobody knows from when on it counts

/** `isCalm`: with less motion. Times are seconds on any clock. */
export function openBars({ isCalm = false } = {}) {
  let shown = Array(BARS).fill(0);
  let latest = null; // { strengths, countsFrom }
  let heardAt = -Infinity;
  let loudAt = -Infinity;
  return {
    /** `strengths` of the eight bands, 0 to 1, and for each from when on the ear counts it, or null
     * (web/music/strengths.js). */
    hear({ strengths, countsFrom }, time) {
      latest = { strengths, countsFrom };
      heardAt = time;
      if (strengths.some((strength, i) => strength > (countsFrom?.[i] ?? LOUD))) loudAt = time;
    },
    /** How it looks `lasts_s` after it was asked for last: { state, heights, countsFrom }. */
    look(time, lasts_s) {
      const isThere = time - heardAt < SILENT_S;
      shown = shown.map((height, i) => {
        const wanted = isThere ? Math.max(LEAST, latest.strengths[i]) : 0;
        if (isCalm) return height + (wanted - height) * Math.min(1, lasts_s / CALM_S);
        return Math.max(wanted, height - SINKS * lasts_s);
      });
      const loudOrQuiet = time - loudAt < LOUD_S ? 'hears' : 'quiet';
      return { state: isThere ? loudOrQuiet : 'nothing', heights: shown, countsFrom: isThere ? latest.countsFrom : null };
    },
  };
}
