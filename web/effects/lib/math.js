/* Numbers, colours and directions: the small tools every effect uses. They run
 * for every LED of every frame, so the busiest ones avoid making arrays.
 */
export const TAU = Math.PI * 2;
export const mod = (a, n) => ((a % n) + n) % n;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const byte = v => Math.min(255, Math.max(0, Math.round(v)));
export const rgb = (r, g, b) => [byte(r), byte(g), byte(b)];
export const smooth = u => u * u * (3 - 2 * u);
export const dist2 = (a, b) => (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2 + (a[4] - b[4]) ** 2;
export const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
/** A colour from a list of [where 0..1, colour] stops. */
export function ramp(stops, u) {
  u = clamp(u, 0, 1);
  for (let k = 1; k < stops.length; k++)
    if (u <= stops[k][0]) return lerp3(stops[k - 1][1], stops[k][1], (u - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
  return stops[stops.length - 1][1].slice();
}
/** A disk tilted from level by `tilt`, leaning towards `toward`: its axis and two directions in it. */
export function tilted(tilt, toward) {
  const n = [Math.sin(tilt) * Math.cos(toward), Math.sin(tilt) * Math.sin(toward), Math.cos(tilt)];
  const e1 = [-Math.sin(toward), Math.cos(toward), 0];
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  return { n, e1, e2 };
}
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a - b, between -pi and pi. */
export const turnBy = (a, b) => mod(a - b + Math.PI, TAU) - Math.PI;
export const dist3 = (L, P) => Math.sqrt((L[2] - P[0]) ** 2 + (L[3] - P[1]) ** 2 + (L[4] - P[2]) ** 2);
