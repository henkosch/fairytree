/* What the bars of a meter do: they leap with the sound and sink by themselves. And what is
 * to be said of it, so that three states can be told apart: 'nothing' arrives, it arrives
 * and is 'quiet', or it 'hears' something. While the page itself has no connection nobody
 * knows, and it is 'waiting'. No screen and no clock here.
 */
export const BARS = 8;
const LEAST = 0.06; // so high they are in silence: one sees that something arrives
const SINKS = 1.6; // of the whole height in a second
const CALM_S = 0.6; // with less motion they follow so slowly
const SILENT_S = 1; // so long without a word, and nothing arrives
const LOUD_S = 1.5; // so long after a sound it is said that there is one

/** `isCalm`: with less motion. Times are seconds on any clock. */
export function openBars({ isCalm = false } = {}) {
  let shown = Array(BARS).fill(0);
  let latest = null; // the sound of a moment: { strengths, isHeard }
  let isConnected = true;
  let heardAt = -Infinity;
  let loudAt = -Infinity;
  return {
    /** `strengths` are those of the bars (effects/engine/hearing/meter-scale.js), and `isHeard` says whether the lights
     * follow that. */
    hear(sound, time) {
      latest = sound;
      heardAt = time;
      if (sound.isHeard) loudAt = time;
    },
    /** Whether anything can come at all. */
    connect(isThere) {
      isConnected = isThere;
      if (!isThere) heardAt = -Infinity;
    },
    /** How it looks `lasts_s` after it was asked for last: { state, heights }. */
    look(time, lasts_s) {
      const isThere = time - heardAt < SILENT_S;
      shown = shown.map((height, i) => {
        const wanted = isThere ? Math.max(LEAST, latest.strengths[i]) : 0;
        if (isCalm) return height + (wanted - height) * Math.min(1, lasts_s / CALM_S);
        return Math.max(wanted, height - SINKS * lasts_s);
      });
      const loudOrQuiet = time - loudAt < LOUD_S ? 'hears' : 'quiet';
      const silent = isConnected ? 'nothing' : 'waiting';
      return { state: isThere ? loudOrQuiet : silent, heights: shown };
    },
  };
}
