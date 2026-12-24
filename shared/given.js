/* What somebody may leave out. A request, an order or a change often has only some of its parts. Here is how the rest
 * of the program deals with that, so that nobody has to ask for each part whether it is there.
 *
 * `null` is there: it says that something is to be none.
 */
const isGiven = value => value !== undefined;

/** Only the parts that are there. */
export const given = parts => Object.fromEntries(Object.entries(parts).filter(([, value]) => isGiven(value)));

/** Whether something is as it should be, or was left out: `isFineIfGiven(mood, its => MOODS.includes(its))`. */
export const isFineIfGiven = (value, isFine) => !isGiven(value) || isFine(value);

/** Does what belongs to each part that is there, one after the other, in the order of `acts`:
 * `await applyGiven(body, { fps: rate => home.setFps(rate) })`. */
export async function applyGiven(parts, acts) {
  for (const [name, act] of Object.entries(acts)) if (isGiven(parts[name])) await act(parts[name]);
}
/** The same where nothing has to be waited for: all is done, or an error thrown, when it returns. */
export function applyGivenNow(parts, acts) {
  for (const [name, act] of Object.entries(acts)) if (isGiven(parts[name])) act(parts[name]);
}
