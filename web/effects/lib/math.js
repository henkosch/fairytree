/* Numbers, colours and directions: the small tools every effect uses. They run
 * for every LED of every frame, so the busiest ones avoid making arrays.
 */
export const TAU = Math.PI * 2;
export const mod = (a, n) => ((a % n) + n) % n;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const byte = v => Math.min(255, Math.max(0, Math.round(v)));
export const rgb = (r, g, b) => [byte(r), byte(g), byte(b)];
export const smooth = u => u * u * (3 - 2 * u);
export const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
/** A colour from a list of [where 0..1, colour] stops. */
export function ramp(stops, u) {
  u = clamp(u, 0, 1);
  for (let k = 1; k < stops.length; k++)
    if (u <= stops[k][0]) return lerp3(stops[k - 1][1], stops[k][1], (u - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
  return stops[stops.length - 1][1].slice();
}
/** The point so far from another one in a direction. */
export const moved = (point, direction, by) => ({ x: point.x + direction.x * by, y: point.y + direction.y * by, z: point.z + direction.z * by });
/** A disk tilted from level by `tilt`, leaning towards `toward`: its axis and two directions in it. */
export function tilted(tilt, toward) {
  const n = { x: Math.sin(tilt) * Math.cos(toward), y: Math.sin(tilt) * Math.sin(toward), z: Math.cos(tilt) };
  const e1 = { x: -Math.sin(toward), y: Math.cos(toward), z: 0 };
  const e2 = { x: n.y * e1.z - n.z * e1.y, y: n.z * e1.x - n.x * e1.z, z: n.x * e1.y - n.y * e1.x };
  return { n, e1, e2 };
}
export const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
/** a - b, between -pi and pi. */
export const turnBy = (a, b) => mod(a - b + Math.PI, TAU) - Math.PI;
/** The square of the distance between two points or LEDs. */
export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
/** The distance between two points or LEDs, whichever comes first. */
export const dist3 = (a, b) => Math.sqrt(dist2(a, b));
