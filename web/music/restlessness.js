/* What tells noise from music. */

/** How restless a sound is by itself, in dB: how much it usually differs from one moment to the next. Music glides from
 * stroke to stroke; noise is another one every hundredth of a second, the more so the deeper it is. It is the median,
 * so the strokes of a drum do not count. Pieces of sound may share some of their samples; those that are `apart` do not. */
export function openRestlessness(apart) {
  const LEARNS_DB = 6; // a second
  const last = Array(apart).fill(0);
  let usual = 0;
  return (db, lasts_s) => {
    const differs = Math.abs(db - last[0]);
    last.shift();
    last.push(db);
    usual = Math.max(0, usual + Math.sign(differs - usual) * LEARNS_DB * lasts_s);
    return usual;
  };
}
