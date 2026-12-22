/* Everything that can be put on the tree, by id. The page and the player ask
 * here, and never look inside an id.
 */
import { EFFECTS } from '../effects/index.js';

/** Patterns for measuring the tree: they can be played, but nobody chooses them for their looks. */
const MEASURING = ['levels', 'space', 'scan', 'calibrate'];

/** What an id stands for: { id, effect, params }, or null if there is no such show. */
export function find(id) {
  const effect = EFFECTS.find(e => e.id === id);
  return effect ? { id, effect, params: {} } : null;
}
/** Everything to choose from, in the order the page shows it. */
export const shows = () => EFFECTS.filter(e => !MEASURING.includes(e.id)).map(e => find(e.id));
