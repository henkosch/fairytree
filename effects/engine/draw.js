/* How the player and the page draw an effect. They use this file only, never
 * the tools in lib/.
 */
import * as tree from './lib/tree.js';
import { renamed } from './former-names.js';
import { madeUpSound } from './hearing/rhythm.js';

/** Puts a layout into use; every effect draws on it from then on. A bad layout
 * throws, and the tree stays as it was. */
export const useTree = layout => tree.useTree(layout);
/** Draws on another tree in between: onTree(layout, () => draw(3)). */
export const onTree = (layout, work) => tree.onTree(layout, work);
/** Those LEDs of a layout that is not, or not yet, in use. */
export const stringsOf = layout => tree.standard(layout);
/** The LEDs in the standard tree's size: for each string its { height 0..1, angle, x, y, z }. */
export const strings = () => tree.strings;
/** The same for a layout that is not in use. */
export const placesOf = layout => tree.standard(layout);

/** Draws an effect on string n (1, 2, ...): a function of the seconds since it
 * started, returning one [r, g, b] for every LED of that string (none, if it
 * has no LEDs). An effect that moves to `sound` (hearing/sound.js) gets that, or the made-up rhythm. */
export function drawer(effect, params, n) {
  let p = { ...effect.defaults, ...renamed(params, effect.defaults), string: n };
  if (effect.forString) p = effect.forString(p, n);
  const still = t => effect.colors(t, p);
  const toSound = (t, sound = madeUpSound(t)) => effect.colors(t, p, sound);
  const colours = effect.sound ? toSound : still;
  return (t, sound) => (tree.strings[n - 1]?.length ? colours(t, sound) : []);
}
