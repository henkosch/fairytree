/* The trees of the home, and what hangs on them. Each has a supervisor, which plays on its
 * strings (supervisor.js), and a lookout for what may not be seen (lookout.js). Here is what
 * concerns several of them: lights go from one tree to another, or two strings are in each
 * other's way (overlaps.js).
 */
import { hideLights, log } from '../shared/node/log.js';
import { isReal, placeOf, sameLights, withFound } from '../shared/same-lights.js';
import { checkFlashing } from './flash-check.js';
import { openLookout } from './lookout.js';
import { setAside } from './overlaps.js';
import { openSupervisor } from './supervisor.js';

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `drivers`: a promise of all there are, `folder` has those of the owner's own. `tell(event)`: see player-api.md, where all that follows is described, too. */
export function openTrees({ drivers, folder, tell }) {
  /** Those that are open, id -> {
   *   supervisor, lookout, label, layout, show
   *   wanted    the strings that are to hang on it; null as long as nobody has said it, for then nothing is played
   *   given     the same as the supervisor has it, with those marked that are not played (overlaps.js)
   *   inPlace   a promise: it plays on them
   *   opened    another object whenever it was opened }
   * Of two strings in each other's way the one on the tree that was opened earlier is played. */
  const trees = new Map();
  const closing = new Set();             // promises: trees that are just giving their lights back

  function newTree(id, label) {
    const tree = { label, layout: null, show: null, wanted: null, given: [], inPlace: null, opened: null };
    tree.supervisor = openSupervisor([], {
      drivers, folder, label,
      found(what) {
        hideLights([what]);
        tree.wanted = withFound(tree.wanted, what);
        tree.given = withFound(tree.given, what);
        tell({ type: 'stringFound', tree: id, ...what });
      },
      changed: strings => tell({ type: 'strings', tree: id, strings }),
      mistake: what => tell({ type: 'effectFailed', ...what }),
      stuck: what => tell({ type: 'effectBlocked', ...what }),
    });
    tree.lookout = openLookout({ onFlash: what => tell({ type: 'flashes', tree: id, ...what }) });
    return tree;
  }
  function look({ lookout, show, layout }) {
    if (show) lookout.follow(show, layout);
  }
  function setLayout(id, layout) {
    const tree = trees.get(id);
    if (!tree) return;
    tree.layout = layout;
    tree.supervisor.setLayout(layout);
    look(tree);
  }

  /** Has a tree play on these strings, as soon as they are free. */
  function give(tree, strings, areFree) {
    if (isSame(tree.given, strings)) return;
    tree.given = strings;
    tree.inPlace = tree.supervisor.configure(strings, areFree);
  }
  function noteAside(tree, strings) {
    strings.forEach((string, i) => {
      const isNew = string.isAside && !tree.given[i]?.isAside;
      if (isNew) log(`[${tree.label}string ${i + 1}] not played: another string has a part of its controller`);
    });
  }
  /** The supervisor that has a string, and its number there, from 0; nothing if it hangs nowhere. By its address on this
   * tree, where somebody may just be setting it up; on another one it may have another address by now. */
  function whoHas(string, id) {
    const own = trees.get(id), others = [...trees.values()].filter(tree => tree !== own);
    const isHere = one => placeOf(one) === placeOf(string), isThere = one => isReal(one) && sameLights(one, string);
    for (const tree of own ? [own, ...others] : others) {
      const i = tree.wanted?.findIndex(tree === own ? isHere : isThere) ?? -1;
      if (i >= 0) return { supervisor: tree.supervisor, i };
    }
    return undefined;
  }

  return {
    get: id => trees.get(id),
    whoHas,
    /** One that is open goes on, and its players with it; everything about it is told anew. */
    open(id, { label = '', layout = null }) {
      const tree = trees.get(id) ?? newTree(id, label);
      trees.delete(id);
      trees.set(id, tree);
      tree.opened = {};
      setLayout(id, layout);
    },
    setLayout,
    setShow(id, show) {
      const tree = trees.get(id);
      if (!tree) return;
      tree.show = show;
      tree.supervisor.setShow(show);
      look(tree);
    },
    /** Lights that go to another tree are let go of first where they were, and so are those of a tree that is closed. */
    async setStrings(strings) {
      hideLights(Object.values(strings).flat());
      const all = await drivers;
      for (const [id, tree] of trees) tree.wanted = strings[id] ?? tree.wanted;
      const hung = [...trees.values()].filter(({ wanted }) => wanted);
      const playable = setAside(hung.map(({ wanted }) => wanted), all);
      const isElsewhere = (one, mine) => (
        isReal(one) && hung.some((tree, k) => tree !== mine && playable[k].some(other => sameLights(one, other)))
      );
      hung.forEach((tree, k) => noteAside(tree, playable[k]));
      const losing = hung.filter(tree => tree.given.some(one => isElsewhere(one, tree)));
      for (const tree of losing) give(tree, tree.given.filter(one => !isElsewhere(one, tree)));
      const waits = [...closing, ...losing.map(({ inPlace }) => inPlace)];
      const areFree = waits.length ? Promise.allSettled(waits) : null;
      hung.forEach((tree, k) => give(tree, playable[k], areFree));
      await Promise.all(hung.map(({ inPlace }) => inPlace));
      // Whoever waits for this knows how they are as soon as it is done.
      for (const { supervisor } of hung) supervisor.tellState(true);
    },
    /** Resolves when its lights are free. */
    async close(id) {
      const tree = trees.get(id);
      if (!tree) return;
      trees.delete(id);
      tree.lookout.close();
      const closed = tree.supervisor.close();
      closing.add(closed);
      await closed.finally(() => closing.delete(closed));
    },
    /** Whether an effect flashes on a tree (flash-check.js); null if the tree was closed or opened anew meanwhile. */
    checkFlashing(id, what) {
      const tree = trees.get(id), opened = tree?.opened;
      return tree ? checkFlashing(what, tree.layout, () => trees.get(id)?.opened !== opened) : null;
    },
  };
}
