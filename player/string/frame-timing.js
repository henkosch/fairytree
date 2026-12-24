/* How evenly the frames leave, for the page and the log. All times are seconds
 * on our own clock.
 */
const FROZEN_S = 1;               // a pause anybody notices: always worth a line
const ASLEEP_S = 60;              // longer than any freeze: the computer slept, and no frame was late
const QUIET_S = 60;               // not more than one line about it in this time
const FIRST_S = 5;                // so long into a show there is a line about it
const LATER_S = 60;               // and then again, if something was late

/** Counts for lights that take `fps` frames a second, and calls `say(line)`. */
export function frameTiming(fps, say) {
  let what = '';                  // the show
  let sent = 0;                   // frames of it, the first of them at `began`, the last at `last`
  let began = 0;
  let last = null;
  let longest = 0;                // the longest gap since the last line
  let late = 0;
  let reported = 0;               // how many of those are in a line already
  let saidAt = -Infinity;

  /** Whether it is time for a line. */
  const isDue = () => sent === FIRST_S * fps || (sent % (LATER_S * fps) === 0 && late > reported);
  function startCounting(t) {
    sent = 1;
    began = t;
  }
  return {
    fps,
    /** Frames left out so far because they would have been late. */
    late: () => late,
    begin(name) {
      what = name;
      sent = 0;
      longest = 0;
      reported = late;
    },
    /** Nothing is sent for now, on purpose. */
    pause() { last = null; },
    /** A frame left at `t`, and that many were left out before the next one. */
    frame(t, leftOut) {
      const gap = last === null ? 0 : t - last;
      last = t;
      if (gap > ASLEEP_S) {
        say(`nothing for ${Math.round(gap / 60)} min: did the computer sleep?`);
        return startCounting(t);
      }
      late += leftOut;
      if (gap > FROZEN_S && t - saidAt > QUIET_S) {
        say(`the picture stood still for ${gap.toFixed(1)} s`);
        saidAt = t;
      }
      if (sent === 0) return startCounting(t);
      sent++;
      longest = Math.max(longest, gap);
      if (!isDue()) return;
      const pace = ((sent - 1) / (t - began)).toFixed(1);
      say(`${what}: ${pace} frames/s, longest gap ${Math.round(longest * 1000)} ms, ${late - reported} late`);
      longest = 0;
      reported = late;
    },
  };
}
