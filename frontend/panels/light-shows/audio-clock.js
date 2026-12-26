/* Which moment of the browser's sound is heard when. The sound has a clock of its own, and what the page hands on is heard
 * only a little later: the browser says how much, as far as it knows. What a loudspeaker without a wire takes besides, it
 * mostly does not know: that is the delay that people set or measure.
 *
 * What the browser says jumps about by some milliseconds, so the middle of the last ones counts.
 */
const KEPT = 25;
/** What it says is only believed if it is not absurd: some browsers got this wrong. */
const ABSURD_S = 0.5;

/** So much the clock of the sound is ahead of that of the page, for what is heard now. */
function aheadNow(context, now_s) {
  const { contextTime = 0, performanceTime = 0 } = context.getOutputTimestamp?.() ?? {};
  const usual = context.currentTime - (context.outputLatency || context.baseLatency || 0) - now_s;
  const said = contextTime - performanceTime / 1000;
  return contextTime > 0 && performanceTime > 0 && Math.abs(said - usual) < ABSURD_S ? said : usual;
}

export function openAudioClock(context, clock = () => performance.now() / 1000) {
  let seen = [];
  return {
    /** Several times a second, while the sound runs. */
    look() {
      seen = [...seen, aheadNow(context, clock())].slice(-KEPT);
    },
    /** The sound had stood still. */
    startOver() {
      seen = [];
    },
    /** On the clock of the sound: when something has to begin to be heard at this moment of the page's clock. */
    timeOf(moment_s) {
      if (!seen.length) this.look();
      return moment_s + seen.toSorted((a, b) => a - b)[Math.floor(seen.length / 2)];
    },
  };
}
