/* The real tree that the page is about: the connection to it, and what it last
 * said. A home can have several; then this is the one that the chooser names, and
 * `all` says whether what is chosen goes to the others, too.
 */
import { announcer } from '../data/announcer.js';
import { memory } from '../data/storage.js';
import { openTreeSwitch } from '../data/tree-switch.js';

/** It knows nothing until begin() is called with the connection the page starts with. */
export function openRealTree() {
  let treeSwitch = null;
  let connection = null;
  let state = null;
  let all = false;
  const listeners = announcer();
  return {
    /** `ending` ends the first connection when another takes its place (data/tree-switch.js). */
    begin(first, ending, toAll) {
      connection = first;
      treeSwitch = openTreeSwitch(first, ending);
      all = toAll;
    },
    get connection() {
      return connection;
    },
    /** What the connection last said, or null if that was nothing yet. */
    get state() {
      return state;
    },
    get all() {
      return all;
    },
    /** Where the page is on its way to: { tree, all }, or null. */
    get going() {
      return treeSwitch?.going ?? null;
    },
    /** Whether there are real lights, and not only the picture. */
    plays: () => !!connection?.can.tree,
    /** Whether nothing may flash, as far as is known. */
    mustNotFlash: () => state?.flashing === false,

    /** The connection of the tree that the chooser names. */
    there: () => treeSwitch.there(),
    /** Does something with it: act(connection). */
    send: act => (treeSwitch.going ? treeSwitch.there().then(act) : act(connection)),

    /** The connection's news. */
    take(now) {
      state = now;
      // Down to one tree again: nothing more to remember.
      if (now.trees || (!all && !memory.get('tree'))) return;
      all = false;
      memory.set({ tree: null, all });
    },
    /** listen(tell): tell(state) whenever there are news. Returns a function that ends it. */
    listen: listeners.listen,
    /** Tells the listeners, also when something they waited for is over. */
    tell: () => listeners.tell(state),

    /** Goes over to the tree with that id; null is the first. Resolves to { connection, layout }, to null if
     * somebody chose yet another one meanwhile, and to an error if it cannot be reached. */
    async goTo(id, toAll) {
      const arrived = await treeSwitch.go({ tree: id, all: toAll });
      if (!arrived) return null;
      ({ connection } = arrived);
      state = null;
      all = toAll;
      memory.set({ tree: id, all });
      return arrived;
    },
  };
}
