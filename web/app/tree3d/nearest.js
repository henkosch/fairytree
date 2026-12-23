/* The four LEDs nearest to a spot. It is asked for every needle, so it has to be quick. */
import * as THREE from '../../vendor/three/three.module.min.js';

// Needles stand close together, so most LEDs need no look: the four nearest of
// any spot within ROUND of `here` are never further from `here` than its own
// fourth one and twice ROUND.
const ROUND = 0.04;

const four = new Float64Array(4);
/** The fourth smallest of these numbers. */
function fourth(numbers) {
  four.fill(Infinity);
  for (let i = 0; i < numbers.length; i++) {
    const one = numbers[i];
    if (one >= four[3]) continue;
    let k = 3;
    for (; k > 0 && one < four[k - 1]; k--) four[k] = four[k - 1];
    four[k] = one;
  }
  return four[3];
}

/** `leds` holds every LED's x, y, z in a row. Returns a function of a point that gives four [distance squared,
 * number of the LED], the nearest first; they are the same four arrays every time. */
export function nearestOf(leds) {
  const count = leds.length / 3;
  const best = Array.from({ length: 4 }, () => [Infinity, 0]);
  const here = new THREE.Vector3(1e9, 0, 0);
  const distances = new Float64Array(count);
  const around = new Uint16Array(count); // those that matter near `here`
  let some = 0; // how many these are

  function squareTo(i, { x, y, z }) {
    const dx = leds[i * 3] - x;
    const dy = leds[i * 3 + 1] - y;
    const dz = leds[i * 3 + 2] - z;
    return dx * dx + dy * dy + dz * dz;
  }
  function lookAround(point) {
    here.copy(point);
    for (let i = 0; i < count; i++) distances[i] = squareTo(i, point);
    const most = (Math.sqrt(fourth(distances)) + 2 * ROUND + 1e-6) ** 2;
    some = 0;
    for (let i = 0; i < count; i++) if (distances[i] <= most) around[some++] = i;
  }
  return point => {
    if (here.distanceToSquared(point) > ROUND * ROUND) lookAround(point);
    for (const one of best) {
      one[0] = 1e9;
      one[1] = 0;
    }
    for (let k = 0; k < some; k++) {
      const square = squareTo(around[k], point);
      if (square >= best[3][0]) continue;
      best[3][0] = square;
      best[3][1] = around[k];
      for (let j = 3; j > 0 && best[j][0] < best[j - 1][0]; j--) {
        const other = best[j];
        best[j] = best[j - 1];
        best[j - 1] = other;
      }
    }
    return best;
  };
}
