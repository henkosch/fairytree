/* The strings of one tree, and the layout they are drawn on. */
import livingRoom from '../shared/trees/living_room.js';
import { tidyLook, widened } from '../shared/trees/look.js';
import { layoutFor } from './points.js';

/** Opens those of a data folder. Until lights are set up there is a simulated one for each one in the layout. */
export function openStrings(store) {
  const layoutKept = () => store.read('layout');
  const width = () => tidyLook(store.read('look'))?.width;
  const simulated = () => {
    const { strings } = layoutKept() || livingRoom;
    return strings.map(string => ({ name: '', driver: 'simulated', leds: string.points.length }));
  };

  let entries = store.read('strings');
  let isSetUp = entries.length > 0;
  if (!isSetUp) entries = simulated();

  return {
    /** Whether they are somebody's, and not the simulated ones. */
    setUp: () => isSetUp,
    all: () => entries,
    own: () => (isSetUp ? entries : []),
    use(next) {
      isSetUp = next.length > 0;
      entries = isSetUp ? next : simulated();
    },
    /** The supervisor found one at a new address. */
    changed(next) {
      entries = next;
    },
    /** What the tree and the page are drawn on. Without lights of our own the simulated ones follow the layout. */
    layout: () => (isSetUp ? layoutFor(layoutKept(), entries, width()) : widened(layoutKept(), width())),
  };
}
