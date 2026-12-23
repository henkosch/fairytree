/* Numbers and geometry. They run for every LED of every picture, so none of
 * them does more than it must.
 */
/** A whole turn as an angle. */
export const TAU = Math.PI * 2;
/** The remainder of a division, never below 0: for everything that repeats. */
export const mod = (x, length) => ((x % length) + length) % length;
export const clamp = (x, least, most) => Math.min(most, Math.max(least, x));

// Points, LEDs and directions: { x, y, z } (tree.js).
/** The square of the distance: enough to find out who is nearer. */
export const squareDistance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
/** The distance between two points or LEDs, whichever comes first. */
export const distance = (place, point) => Math.sqrt(squareDistance(place, point));
/** How far one direction goes along another: 0 if they are at right angles. */
export const dot = (first, second) => first.x * second.x + first.y * second.y + first.z * second.z;
/** The point so far from another one, in a direction. */
export const moved = (point, direction, by) =>
  ({ x: point.x + direction.x * by, y: point.y + direction.y * by, z: point.z + direction.z * by });
/** A point turned round the trunk by an angle: what is painted on turned places turns the other way. */
export function turned(point, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: c * point.x - s * point.y, y: s * point.x + c * point.y, z: point.z };
}
/** From one angle to another the short way, between -pi and pi: angle - other. */
export const turnBy = (angle, other) => mod(angle - other + Math.PI, TAU) - Math.PI;
/** A disk tilted from level by `tilt`, leaning towards `toward`: its axis `n`
 * and two directions in it, `e1` and `e2`. */
export function tilted(tilt, toward) {
  const n = { x: Math.sin(tilt) * Math.cos(toward), y: Math.sin(tilt) * Math.sin(toward), z: Math.cos(tilt) };
  const e1 = { x: -Math.sin(toward), y: Math.cos(toward), z: 0 };
  const e2 = { x: n.y * e1.z - n.z * e1.y, y: n.z * e1.x - n.x * e1.z, z: n.x * e1.y - n.y * e1.x };
  return { n, e1, e2 };
}
