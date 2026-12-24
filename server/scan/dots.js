/* Finds the lights in a picture: bright, sharp dots. */

/** Pixels: the glow of the neighbourhood is measured on a ring this far out, and taken away. */
export const RING = 5;
const SLANTED = 4;                      // the same distance along a diagonal
const HALF = 2;                         // a dot reaches this far around its brightest pixel

/** Local peaks that stand out from the ring around them by at least `least`, each
 * { u, v: where, to a part of a pixel, out: by how much it stands out }. */
export function peaksOf(image, width, height, least) {
  const found = [], margin = RING + HALF;
  for (let y = margin; y < height - margin; y++) {
    for (let x = margin; x < width - margin; x++) {
      const at = y * width + x;
      if (image[at] < least || !isPeak(image, at, width)) continue;
      const ring = ringAround(image, at, width), out = image[at] - ring;
      if (out >= least) found.push({ ...middleOf(image, x, y, width, ring), out });
    }
  }
  return found;
}
/** Of two neighbours that are equally bright only one is a peak. */
function isPeak(image, at, width) {
  const v = image[at], above = at - width, below = at + width;
  return v >= image[at - 1] && v > image[at + 1] && v >= image[above] && v > image[below]
    && v >= image[above - 1] && v >= image[above + 1] && v > image[below - 1] && v > image[below + 1];
}
function ringAround(image, at, width) {
  const above = at - SLANTED * width, below = at + SLANTED * width;
  return (image[at - RING] + image[at + RING] + image[at - RING * width] + image[at + RING * width]
    + image[above - SLANTED] + image[above + SLANTED] + image[below - SLANTED] + image[below + SLANTED]) / 8;
}
/** The centre of a dot, weighed by how much each pixel is brighter than the ring. */
function middleOf(image, x, y, width, ring) {
  let weight = 0, alongX = 0, alongY = 0;
  for (let dy = -HALF; dy <= HALF; dy++) {
    for (let dx = -HALF; dx <= HALF; dx++) {
      const light = Math.max(0, image[(y + dy) * width + x + dx] - ring);
      weight += light;
      alongX += light * dx;
      alongY += light * dy;
    }
  }
  return { u: x + alongX / weight, v: y + alongY / weight };
}

/** The brightest `most` of the peaks, none nearer to a brighter one than `apart` pixels. */
export function brightest(peaks, most, apart = 3) {
  const taken = cells(apart), kept = [];
  for (const peak of [...peaks].sort((a, b) => b.out - a.out)) {
    if (taken.near(peak.u, peak.v).length) continue;
    taken.put(peak);
    kept.push(peak);
    if (kept.length === most) break;
  }
  return kept;
}

/** Things with a place { u, v }, in squares of this size, so that those around a place are found quickly. */
export function cells(size) {
  const squares = new Map(), numberOf = (u, v) => Math.floor(u / size) * 4096 + Math.floor(v / size);
  return {
    put(one) {
      const number = numberOf(one.u, one.v);
      if (!squares.has(number)) squares.set(number, []);
      squares.get(number).push(one);
    },
    /** All in the square of a place, and in the eight around it. */
    near(u, v) {
      const found = [];
      for (let du = -size; du <= size; du += size) {
        for (let dv = -size; dv <= size; dv += size) found.push(...squares.get(numberOf(u + du, v + dv)) ?? []);
      }
      return found;
    },
  };
}
