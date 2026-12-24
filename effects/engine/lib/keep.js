/* What takes long to work out and stays the same as long as the tree does. */

/** For each list of LEDs what was worked out from it, by a key. Another tree has other lists, so
 * nothing of it is left then. */
const kept = new WeakMap();
const MOST = 1000;
/** What workOut() returns, but it is asked only once for these LEDs (`placesOf(settings)`,
 * `allLeds`) and this key, which has to say everything else that it depends on. */
export function keep(places, key, workOut) {
  if (!kept.has(places)) kept.set(places, new Map());
  const here = kept.get(places);
  if (!here.has(key)) {
    if (here.size >= MOST) here.clear();                     // somebody drags a control through hundreds of values
    here.set(key, workOut());
  }
  return here.get(key);
}
