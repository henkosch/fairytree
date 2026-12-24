/* The trees of the home, and what hangs on them. Each has a supervisor, which plays on its
 * strings (keeper.js), and a lookout for what may not be seen (lookout.js). Here is what
 * concerns several of them: lights go from one tree to another, or two strings are in each
 * other's way (overlaps.js).
 */
import { log } from '../shared/node/log.js';
import { isReal, placeOf, sameLights, withFound } from '../shared/same-lights.js';
import { checkFlashing } from './flash-check.js';
import { openSupervisor } from './keeper.js';
import { openLookout } from './lookout.js';
import { asTold, isAside, setAside } from './overlaps.js';

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `drivers`: a promise of all there are. `tell(event)`: see player-api.md, where all that follows is described, too. */
export function openTrees({ drivers, tell }) {
  /** Those that are open, id -> {
   *   supervisor, lookout, label, layout, show
   *   strings   what is to hang on it; null as long as nobody has said it, for then nothing is played
   *   given     the same as the supervisor has it, with those marked that are not played (overlaps.js)
   *   inPlace   a promise: it plays on them
   *   opened    another object whenever it was opened }
   * Of two strings in each other's way the one on the tree that was opened earlier is played. */
  const trees = new Map();
  const closing = new Set();             // promises: trees that are just giving their lights back

  function newTree(id, label) {
    const tree = { label, layout: null, show: null, strings: null, given: [], inPlace: null, opened: null };
    tree.supervisor = openSupervisor([], {
      drivers, label,
      found(what) {
        tree.strings = withFound(tree.strings, what);
        tree.given = withFound(tree.given, what);
        tell({ type: 'stringFound', tree: id, ...what });
      },
      changed: strings => tell({ type: 'strings', tree: id, strings: strings.map(asTold) }),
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
      const isNew = isAside(string) && !(tree.given[i] && isAside(tree.given[i]));
      if (isNew) log(`[${tree.label}string ${i + 1}] not played: another string has a part of its controller`);
    });
  }
  /** The supervisor that has a string, and its number there, from 0; nothing if it hangs nowhere. By its address on this
   * tree, where somebody may just be setting it up; on another one it may have another address by now. */
  function whoHas(string, id) {
    const isIt = (one, itsTree) => (itsTree === id ? placeOf(one) === placeOf(string) : isReal(string) && sameLights(one, string));
    const own = trees.get(id), others = [...trees.entries()].filter(([other]) => other !== id);
    for (const [itsTree, { strings, supervisor }] of [...(own ? [[id, own]] : []), ...others]) {
      const i = strings?.findIndex(one => isIt(one, itsTree)) ?? -1;
      if (i >= 0) return { supervisor, i };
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
    async setStrings(wanted) {
      const all = await drivers;
      for (const [id, tree] of trees) tree.strings = wanted[id] ?? tree.strings;
      const hung = [...trees.values()].filter(({ strings }) => strings);
      const toPlay = setAside(hung.map(({ strings }) => strings), all);
      const isElsewhere = (one, mine) => (
        isReal(one) && hung.some((tree, k) => tree !== mine && toPlay[k].some(other => sameLights(one, other)))
      );
      hung.forEach((tree, k) => noteAside(tree, toPlay[k]));
      const losing = hung.filter(tree => tree.given.some(one => isElsewhere(one, tree)));
      for (const tree of losing) give(tree, tree.given.filter(one => !isElsewhere(one, tree)));
      const waits = [...closing, ...losing.map(({ inPlace }) => inPlace)];
      const areFree = waits.length ? Promise.allSettled(waits) : null;
      hung.forEach((tree, k) => give(tree, toPlay[k], areFree));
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
      await closed;
      closing.delete(closed);
    },
    /** Whether an effect flashes on a tree (flash-check.js); null if the tree was closed or opened anew meanwhile. */
    checkFlashing(id, what) {
      const tree = trees.get(id), opened = tree?.opened;
      return tree ? checkFlashing(what, tree.layout, () => trees.get(id)?.opened !== opened) : null;
    },
  };
}
