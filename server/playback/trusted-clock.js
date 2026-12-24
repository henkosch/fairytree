/* The time of day, and whether to believe it. A Raspberry Pi has no clock of its
 * own: until the network tells it the time it goes on from when it was switched
 * off, or from 1970. So after a start the clock is not believed while it is
 * behind what we saw before; but not for ever, because that may have been the
 * wrong one.
 */

/** No tree plays by this program before then. */
const EARLIEST = Date.UTC(2026, 11, 1);
const PATIENCE_S = 30 * 60;
/** So far ahead the clock must have been to be worth a word. */
const AHEAD_MS = 60e3;

/**
 * wall        the time of day in ms, as the computer has it
 * clock       seconds that only ever run forward (shared/node/clock.js)
 * seen        the latest time that was right, from before the start
 * notBefore() a time that is certainly over, if there is any
 */
export function openTrustedClock({ wall, clock, seen = 0, notBefore }) {
  const opened = clock();
  let latest = seen;
  let isSure = false;
  function isTrusted() {
    isSure ||= wall() >= Math.max(latest, notBefore()) || clock() - opened > PATIENCE_S;
    return isSure && wall() >= EARLIEST;
  }
  return {
    now: wall,
    isTrusted,
    /** Notes the time, if it is right. Returns the latest one that was: to be kept for the next start. */
    note() {
      if (isTrusted()) latest = wall();
      return latest;
    },
    /** It was ahead, and has been set right since it was last noted. */
    wasAhead: () => isTrusted() && latest - wall() > AHEAD_MS,
  };
}
