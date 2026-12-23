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
/** A disk tilted from level by `tilt`, leaning towards `toward`, as three directions: its `axis`, and in the disk
 * the one that is `level` and the one that goes `uphill`. fromMiddle(place, axis) (tree.js) is how far a place
 * is above such a disk in the middle of the tree. */
export function tilted(tilt, toward) {
  const steep = Math.sin(tilt), flat = Math.cos(tilt), x = Math.cos(toward), y = Math.sin(toward);
  return {
    axis: { x: steep * x, y: steep * y, z: flat },
    level: { x: -y, y: x, z: 0 },
    uphill: { x: -flat * x, y: -flat * y, z: steep },
  };
}
