/* How evenly the frames leave, for the page and the log. All times are seconds
 * on our own clock.
 */
const FROZEN_S = 1;               // a pause anybody notices: always worth a line
const ASLEEP_S = 60;              // longer than any freeze: the computer slept, and no frame was late
const QUIET_S = 60;               // not more than one line about it in this time

export function evenness(fps, say) {
  let what = '', sent = 0, began = 0, last = null, longest = 0;
  let late = 0, reported = 0, saidAt = -Infinity;
  return {
    fps,
    /** Frames left out so far because they would have been late. */
    late: () => late,
    begin(name) { what = name; sent = 0; longest = 0; reported = late; },
    /** Nothing is sent for now, on purpose. */
    pause() { last = null; },
    /** A frame left at `t`, and that many were left out before the next one. */
    frame(t, skipped) {
      const gap = last === null ? 0 : t - last;
      last = t; sent++;
      if (gap > ASLEEP_S) {
        say(`nothing for ${Math.round(gap / 60)} min: did the computer sleep?`);
        sent = 1; began = t;
        return;
      }
      late += skipped;
      if (gap > FROZEN_S && t - saidAt > QUIET_S) { say(`the picture stood still for ${gap.toFixed(1)} s`); saidAt = t; }
      if (sent === 1) { began = t; return; }
      longest = Math.max(longest, gap);
      // After the first seconds of a show, then once a minute if something was late.
      const minute = sent % (60 * fps) === 0;
      if (sent !== 5 * fps && !(minute && late > reported)) return;
      say(`${what}: ${((sent - 1) / (t - began)).toFixed(1)} frames/s, longest gap ${Math.round(longest * 1000)} ms, ${late - reported} late`);
      longest = 0; reported = late;
    },
  };
}
