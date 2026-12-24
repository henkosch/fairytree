/* How a real tree looks in the picture, for everybody at home: kept by the
 * server in the tree's look.json, and only as far as somebody said something.
 *
 *   { fir, baubles, table, height, width }
 *   fir      one of KINDS
 *   table    whether it stands on a table, as a small one may
 *   height   metres from the lowest LED to the highest
 *   width    at the bottom, for a height of 1: only for a tree that was not measured
 *
 * It is about the picture. Only the width has to do with the effects: it says
 * where the LEDs of a tree probably are that nobody has measured.
 */

/** The firs of the picture (frontend/tree3d/kinds.js), and 'none': the lights alone. */
export const KINDS = ['nordmann', 'slim', 'spruce', 'none'];
/** [least, most, step], also for the trees somebody makes up (ready.js). */
export const SIZES = { width: [0.2, 1, 0.02], height: [0.5, 1.7, 0.05] };
/** What a tree is as long as nobody says otherwise: that of naturalTree. */
export const USUAL_WIDTH = 0.46;

/** A number as one of the steps of its range. */
export const inRange = (v, [min, max, step]) => +Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(2);

/** Only what makes sense, whoever sent it; null if nothing does. */
export function tidyLook(given) {
  const look = { ...(KINDS.includes(given?.fir) && { fir: given.fir }) };
  for (const key of ['baubles', 'table']) {
    if (typeof given?.[key] === 'boolean') look[key] = given[key];
  }
  for (const [key, range] of Object.entries(SIZES)) {
    if (Number.isFinite(given?.[key])) look[key] = inRange(given[key], range);
  }
  return Object.keys(look).length ? look : null;
}

/** Higher trees stand on the floor. */
export const TABLE = { most: 1, base: 0.5 };

/** Whether the places of its LEDs are only guessed, so somebody may say how wide the tree is. */
export const canWiden = layout => !!layout?.guessed;
/** A guessed layout as wide as its owner says; every LED stays as high as it was. */
export function widened(layout, width) {
  if (!canWiden(layout) || !width || width === USUAL_WIDTH) return layout;
  const by = width / USUAL_WIDTH, wider = v => +(v * by).toFixed(3);
  const strings = layout.strings.map(string => (
    { ...string, points: string.points.map(([x, y, z]) => [wider(x), wider(y), z]) }
  ));
  return { ...layout, strings };
}
