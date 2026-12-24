/* The arithmetic below bundle-adjustment.js: many wishes, each a sum of a few unknowns that
 * should become 0, and the change of the unknowns that serves all of them best.
 *
 * The method is Gauss-Newton with damping (Levenberg-Marquardt) on the normal
 * equations. There are thousands of unknowns, but an LED only has to do with its
 * two neighbours on either side and with the phones:
 *
 *      LEDs    | band     border |        band     a narrow strip along the diagonal
 *      phones  | border'  corner |        corner   small and full
 *
 * So the band is worked off LED by LED (banded Cholesky decomposition). What is
 * left of the corner then (the Schur complement) is solved for the phones by
 * Gaussian elimination, and from them back to the LEDs. That takes milliseconds.
 */

/** So far apart two coordinates of LEDs may be in one wish: three neighbours, x, y and z each. */
const BAND = 9;
/** Keeps the corner solvable where nothing pulls at a phone. */
const TINY = 1e-9;

/**
 * coordinates   how many unknowns the LEDs have; these come first
 * others        how many the phones have; these follow
 * hold          the LEDs stay where they are: only the phones move
 */
export function openLeastSquares({ coordinates, others, hold }) {
  // The border and the corner have the right-hand side of the equations as their last column.
  const width = others + 1;
  const band = new Float64Array(coordinates * BAND);        // [row, how far left of the diagonal]
  const border = new Float64Array(coordinates * width);
  const corner = new Float64Array(others * width);
  let kept = null;

  /** Adds a wish: `value` plus `factors` times the change of `unknowns` should be 0.
   * The larger its `weight`, the more it counts. */
  function add(unknowns, factors, value, weight) {
    for (let p = 0; p < unknowns.length; p++) {
      const pull = weight * factors[p];
      if (unknowns[p] >= coordinates) addToCorner(unknowns[p] - coordinates, pull, unknowns, factors, value);
      else if (!hold) addToLed(unknowns[p], pull, unknowns, factors, value);
    }
  }
  function addToLed(row, pull, unknowns, factors, value) {
    for (let q = 0; q < unknowns.length; q++) {
      const column = unknowns[q];
      if (column >= coordinates) border[row * width + column - coordinates] += pull * factors[q];
      else if (column <= row) band[row * BAND + row - column] += pull * factors[q];
    }
    border[row * width + others] -= pull * value;
  }
  function addToCorner(row, pull, unknowns, factors, value) {
    for (let q = 0; q < unknowns.length; q++) {
      const column = unknowns[q] - coordinates;
      if (column >= 0) corner[row * width + column] += pull * factors[q];
    }
    corner[row * width + others] -= pull * value;
  }

  /** The change of all unknowns: { leds, phones }, or null if there is none. The more damping, the smaller
   * the step. It uses the equations up: restore() brings them back. */
  function solve(damping) {
    if (!hold && !workOffLeds(damping)) return null;
    for (let p = 0; p < others; p++) corner[p * width + p] = corner[p * width + p] * (1 + damping) + TINY;
    const phones = eliminate(corner, others);
    if (!phones) return null;
    return { leds: hold ? null : backToLeds(phones), phones };
  }

  /** Decomposes the band in place, and takes what the LEDs say about the phones over into the corner. */
  function workOffLeds(damping) {
    for (let row = 0; row < coordinates; row++) band[row * BAND] *= 1 + damping;
    for (let row = 0; row < coordinates; row++) {
      if (!decomposeRow(row)) return false;
      const from = row * width;
      for (let k = Math.max(0, row - BAND + 1); k < row; k++) {
        const factor = band[row * BAND + row - k], above = k * width;
        if (factor) for (let q = 0; q < width; q++) border[from + q] -= factor * border[above + q];
      }
      const scale = 1 / band[row * BAND];
      for (let q = 0; q < width; q++) border[from + q] *= scale;
      for (let p = 0; p < others; p++) {
        const factor = border[from + p], into = p * width;
        if (factor) for (let q = 0; q < width; q++) corner[into + q] -= factor * border[from + q];
      }
    }
    return true;
  }
  /** One row of the Cholesky decomposition. False if the equations have no single solution. */
  function decomposeRow(row) {
    const first = Math.max(0, row - BAND + 1), own = row * BAND + row;         // band[own - column] is in this row
    for (let column = first; column < row; column++) {
      const other = column * BAND + column;
      let sum = band[own - column];
      for (let k = first; k < column; k++) sum -= band[own - k] * band[other - k];
      band[own - column] = sum / band[other - column];
    }
    let square = band[own - row];
    for (let k = first; k < row; k++) square -= band[own - k] * band[own - k];
    if (square <= 0) return false;
    band[own - row] = Math.sqrt(square);
    return true;
  }
  /** The change of the LEDs, given that of the phones, from the last one to the first. */
  function backToLeds(phones) {
    const leds = new Float64Array(coordinates);
    for (let row = coordinates - 1; row >= 0; row--) {
      let sum = border[row * width + others];
      for (let q = 0; q < others; q++) sum -= border[row * width + q] * phones[q];
      for (let k = row + 1; k < Math.min(coordinates, row + BAND); k++) sum -= band[k * BAND + k - row] * leds[k];
      leds[row] = sum / band[row * BAND];
    }
    return leds;
  }

  return {
    add,
    clear() { for (const part of [band, border, corner]) part.fill(0); },
    keep() { kept = [band, border, corner].map(part => part.slice()); },
    restore() { [band, border, corner].forEach((part, i) => part.set(kept[i])); },
    solve,
  };
}

/** Solves `count` equations, a row each, whose last column is the right-hand side
 * (Gaussian elimination with pivoting). Null if they have no single solution. */
function eliminate(matrix, count) {
  const width = count + 1;
  for (let column = 0; column < count; column++) {
    const pivot = largestBelow(matrix, column, count);
    if (Math.abs(matrix[pivot * width + column]) < 1e-14) return null;
    if (pivot !== column) swapRows(matrix, pivot, column, width);
    for (let row = column + 1; row < count; row++) {
      const factor = matrix[row * width + column] / matrix[column * width + column];
      if (factor) for (let k = column; k < width; k++) matrix[row * width + k] -= factor * matrix[column * width + k];
    }
  }
  const solution = new Float64Array(count);
  for (let row = count - 1; row >= 0; row--) {
    let sum = matrix[row * width + count];
    for (let k = row + 1; k < count; k++) sum -= matrix[row * width + k] * solution[k];
    solution[row] = sum / matrix[row * width + row];
  }
  return solution;
}
function largestBelow(matrix, column, count) {
  const sizeOf = row => Math.abs(matrix[row * (count + 1) + column]);
  let largest = column;
  for (let row = column + 1; row < count; row++) if (sizeOf(row) > sizeOf(largest)) largest = row;
  return largest;
}
function swapRows(matrix, a, b, width) {
  const row = matrix.slice(a * width, (a + 1) * width);
  matrix.copyWithin(a * width, b * width, (b + 1) * width);
  matrix.set(row, b * width);
}
