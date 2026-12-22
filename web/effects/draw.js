/* How the player and the page draw an effect. They use this file only, never
 * the tools in lib/.
 */
import { tree, tree2 } from './lib/tree.js';

/** Puts a layout into use; every effect draws on it from then on. */
export function useTree(layout) {
  if (layout.strings.length !== 2 || layout.strings.some(s => s.points.length !== 200)) throw new Error('only two strings of 200 LEDs so far');
}
/** The LEDs in the standard tree's size: for each string its [height 0..1, angle, x, y, z]. */
export const strings = () => [tree, tree2];

/** Draws an effect on string n (1, 2, ...): a function of the seconds since it
 * started, returning one [r, g, b] for every LED of that string. */
export function drawer(effect, params, n) {
  let p = { ...effect.defaults, ...params, string: n };
  if (effect.forString) p = effect.forString(p, n);
  else if (n > 1 && effect.second) p = effect.second(p);
  return t => effect.colors(t, p);
}
