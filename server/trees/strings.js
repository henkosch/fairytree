/* The strings of one tree, and the layout they are drawn on. */
import { withFound } from '../../shared/same-lights.js';
import livingRoom from '../../shared/trees/living_room.js';
import { tidyLook, widened } from '../../shared/trees/look.js';
import { layoutFor } from './layout-points.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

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
  const saving = openSaveWithRetry(() => store.write('strings', entries));

  return {
    /** Whether they are somebody's, and not the simulated ones. */
    setUp: () => isSetUp,
    all: () => entries,
    own: () => (isSetUp ? entries : []),
    /** Others hang there now; whoever says so has kept them. */
    use(next) {
      saving.isKept();
      isSetUp = next.length > 0;
      entries = isSetUp ? next : simulated();
    },
    /** The player has found the lights of one at a new address, or knows now who they are (stringFound in
     * docs/architecture/player-api.md). Unless they do not hang here any more, that is kept. */
    found(what) {
      const next = withFound(entries, what);
      if (JSON.stringify(next) === JSON.stringify(entries)) return;
      entries = next;
      saving.tryIt();
    },
    close: saving.close,
    /** What the tree and the page are drawn on. Without lights of our own the simulated ones follow the layout. */
    layout: () => (isSetUp ? layoutFor(layoutKept(), entries, width()) : widened(layoutKept(), width())),
  };
}
