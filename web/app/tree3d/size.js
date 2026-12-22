/* How large a tree is, in metres from its lowest LED to its highest. */

/** Below this a tree is a small one: everything about it is smaller, also its needles and its pot. */
const SMALL = 1.2;
export const sizeOf = high => Math.min(1, high / SMALL);
/** From the floor to the top, without what stands on it. */
export const wholeHeight = high => high + 0.42 * sizeOf(high);
