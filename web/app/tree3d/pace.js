/* How much is drawn. A slow phone gets fewer pixels, then fewer needles, until it
 * keeps up.
 */
/** Pixels of the picture for one of the page, and the share of the needles. */
const LEVELS = [
  { ratio: 2, share: 1 },
  { ratio: 1.5, share: 1 },
  { ratio: 1.25, share: 0.5 },
  { ratio: 1, share: 0.5 },
];
const SLOW_MS = 45; // a frame that takes longer
/** After so many frames, or so much time, one can say how long they take. */
const FRAMES = 45;
const LONG_MS = 2500;

export function openPace() {
  const levels = LEVELS.map(({ ratio, share }) => ({ ratio: Math.min(devicePixelRatio, ratio), share }));
  let level = 0;
  let last = 0;
  let frames = 0;
  let spent = 0;
  const isSame = (a, b) => a.ratio === b.ratio && a.share === b.share;

  function measureAgain() {
    last = frames = spent = 0;
  }
  document.addEventListener('visibilitychange', measureAgain);
  return {
    /** { ratio, share } as they are now. */
    get level() {
      return levels[level];
    },
    /** What was measured does not count: something else than drawing took its time. */
    measureAgain,
    /** A frame was drawn at `now`. Returns whether there is less to draw from now on. */
    drawn(now) {
      if (last) {
        frames++;
        spent += now - last;
      }
      last = now;
      if (frames < FRAMES && spent < LONG_MS) return false;
      const isSlow = spent / frames > SLOW_MS && level < levels.length - 1;
      if (isSlow) {
        do level++;
        while (level < levels.length - 1 && isSame(levels[level], levels[level - 1]));
      }
      measureAgain();
      return isSlow;
    },
  };
}
