/* A phone as a pinhole camera: { R, C, f }.
 *
 *   R   which way it looks, a rotation matrix row by row: right, down, ahead
 *   C   where it is, [x, y, z]
 *   f   the logarithm of its focal length in pixels: zooming by a factor is a sum
 *
 * Lengths are in LED spacings along the wire, places in the picture in pixels
 * from its middle.
 */

/** Of a camera: 3 numbers to turn it, 3 to move it, and its focal length. This is their order. */
export const CAMERA = { unknowns: 7, turn: 0, move: 3, focal: 6 };

/** A phone looking level from a side. */
export function phone(yaw, centre, distance, focal) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return {
    R: [sin, -cos, 0, 0, 0, -1, cos, sin, 0],
    C: [centre[0] - distance * cos, centre[1] - distance * sin, centre[2]],
    f: Math.log(focal),
  };
}

/** The point that begins at X[i], as the phone has it: [to the right, down, ahead]. */
export function fromPhone({ R, C }, X, i = 0) {
  const x = X[i] - C[0], y = X[i + 1] - C[1], z = X[i + 2] - C[2];
  return [
    R[0] * x + R[1] * y + R[2] * z,
    R[3] * x + R[4] * y + R[5] * z,
    R[6] * x + R[7] * y + R[8] * z,
  ];
}

/** Where a phone sees that point: [u, v, how far ahead]. */
export function look(cam, X, i = 0) {
  const [right, down, ahead] = fromPhone(cam, X, i), focal = Math.exp(cam.f);
  return [focal * right / ahead, focal * down / ahead, ahead];
}

/** The phone after a step: `change` has its unknowns from place `at` on. */
export function moved(cam, change, at) {
  const { turn, move, focal } = CAMERA;
  return {
    R: turned(cam.R, change.subarray(at + turn, at + turn + 3)),
    C: cam.C.map((value, axis) => value + change[at + move + axis]),
    f: cam.f + change[at + focal],
  };
}

/** A rotation matrix, turned about an axis by as much as that axis is long (Rodrigues' formula). */
function turned(R, axis) {
  const angle = Math.hypot(...axis);
  if (angle <= 1e-12) return R;
  const [x, y, z] = axis.map(value => value / angle);
  const cos = Math.cos(angle), sin = Math.sin(angle), rest = 1 - cos;
  const turn = [
    [cos + x * x * rest, x * y * rest - z * sin, x * z * rest + y * sin],
    [x * y * rest + z * sin, cos + y * y * rest, y * z * rest - x * sin],
    [x * z * rest - y * sin, y * z * rest + x * sin, cos + z * z * rest],
  ];
  const columns = [0, 1, 2];
  return turn.flatMap(row => columns.map(c => row[0] * R[c] + row[1] * R[3 + c] + row[2] * R[6 + c]));
}
