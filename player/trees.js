/* The trees of the home, and what hangs on them. Each has a supervisor, which plays on its
 * strings (supervisor/supervisor.js), and a flash monitor for what may not be seen (drawing/flash-monitor.js). Here is
 * what concerns several of them: lights go from one tree to another, or two strings are in each
 * other's way (supervisor/overlaps.js).
 */
import { openHeard } from '../effects/engine/hearing/heard.js';
import { now } from '../shared/node/clock.js';
import { hideLights, log } from '../shared/node/log.js';
import { isReal, placeOf, sameLights, withFound } from '../shared/same-lights.js';
import { checkFlashing } from './drawing/flash-check.js';
import { openFlashMonitor } from './drawing/flash-monitor.js';
import { setAside, wouldFight } from './supervisor/overlaps.js';
import { openSupervisor } from './supervisor/supervisor.js';

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `drivers`: a promise of all there are, `folder` has those of the owner's own. `tell(event)`: see player-api.md,
 * where all that follows is described, too. */
export function openTrees({ drivers, folder, tell }) {
  /** Those that are open, id -> {
   *   supervisor, flash monitor, label, layout, show
   *   heard     what a microphone hears (effects/engine/hearing/heard.js)
   *   wanted    the strings that are to hang on it; null as long as nobody has said it, for then nothing is played
   *   given     the same as the supervisor has it, with those marked that are not played (supervisor/overlaps.js)
   *   opened    another object whenever it was opened
   *   closed    a promise once it is being closed: its lights are free }
   * Of two strings in each other's way the one on the tree that was opened earlier is played. */
  const trees = new Map();
  /** The lights that a tree is just letting go of: { tree, string, isGone: a promise, gone() }. Whoever gets them waits
   * for that, and for nothing else. */
  const leaving = new Set();

  function newTree(id, label) {
    const tree = { label, layout: null, show: null, heard: openHeard(), wanted: null, given: [], opened: null, closed: null };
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
    tree.flashMonitor = openFlashMonitor({
      onFlash: what => tell({ type: 'flashes', tree: id, ...what }),
      isHeard: () => tree.heard.shareAt(now()) === 1,
    });
    return tree;
  }
  function look({ flashMonitor, show, layout }) {
    if (show) flashMonitor.follow(show, layout);
  }
  function setLayout(id, layout) {
    const tree = trees.get(id);
    if (!tree) return;
    tree.layout = layout;
    tree.supervisor.setLayout(layout);
    look(tree);
  }

  /** Notes that a tree lets go of these strings, of those it was given. */
  function noteLeaving(tree, strings) {
    return strings.map(string => {
      const { promise: isGone, resolve } = Promise.withResolvers(), one = { tree, string, isGone };
      one.gone = () => {
        leaving.delete(one);
        resolve();
      };
      leaving.add(one);
      return one;
    });
  }
  /** Has some trees play on other strings: a Map of tree -> what it is given. Resolves when they do. */
  async function give(changes, all) {
    const has = (strings, wanted) => strings.some(one => !one.isAside && sameLights(one, wanted));
    const ways = [...changes].map(([tree, next]) => {
      const before = tree.given;
      const goings = noteLeaving(tree, before.filter(one => !one.isAside && !has(next, one)));
      tree.given = next;
      return { tree, before, next, goings };
    });
    // Only now it is known what all of them let go of.
    await Promise.all(ways.map(async ({ tree, before, next, goings }) => {
      const isTaken = before.map(one => isReal(one) && [...trees.values()].some(other => other !== tree && has(other.given, one)));
      const areFree = next.map(entry => Promise.all(
        [...leaving].filter(one => one.tree !== tree && !entry.isAside && wouldFight(one.string, entry, all)).map(({ isGone }) => isGone),
      ));
      try {
        await tree.supervisor.configure(next, {
          isTaken: i => isTaken[i],
          areFree: i => areFree[i],
          left: i => goings.find(({ string }) => string === before[i])?.gone(),
        });
      } finally {
        // If the tree was closed meanwhile, its lights are free when that is done.
        await tree.closed;
        for (const one of goings) one.gone();
      }
    }));
  }
  function noteAside(tree, strings) {
    strings.forEach((string, i) => {
      const isNew = string.isAside && !tree.given[i]?.isAside;
      if (isNew) log(`[${tree.label}string ${i + 1}] not played: another string has a part of its controller`);
    });
  }
  /** The supervisor that has a string, and its number there, from 0; null if it hangs nowhere. By its address on this
   * tree, where somebody may just be setting it up; on another one it may have another address by now. */
  function whoHas(string, id) {
    const own = trees.get(id), others = [...trees.values()].filter(tree => tree !== own);
    const isHere = one => placeOf(one) === placeOf(string), isThere = one => isReal(one) && sameLights(one, string);
    for (const tree of own ? [own, ...others] : others) {
      const i = tree.wanted?.findIndex(tree === own ? isHere : isThere) ?? -1;
      if (i >= 0) return { supervisor: tree.supervisor, i };
    }
    return null;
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
      // Whoever begins from the beginning knows nothing of how they are. An event never comes in the middle of a
      // command.
      if (tree.given.length) queueMicrotask(() => tree.supervisor.tellState(true));
    },
    setLayout,
    setShow(id, show) {
      const tree = trees.get(id);
      if (!tree) return;
      tree.show = show;
      tree.supervisor.setShow(show);
      look(tree);
    },
    setSound(id, pieces) {
      const tree = trees.get(id);
      if (!tree) return;
      if (pieces) tree.heard.add(pieces);
      else tree.heard.end(now());
      tree.supervisor.setSound(pieces);
    },
    /** Resolves when the trees that this changes play on their strings. */
    async setStrings(strings) {
      hideLights(Object.values(strings).flat());
      const all = await drivers;
      for (const [id, tree] of trees) tree.wanted = strings[id] ?? tree.wanted;
      const hung = [...trees.values()].filter(({ wanted }) => wanted);
      const playable = setAside(hung.map(({ wanted }) => wanted), all);
      hung.forEach((tree, k) => noteAside(tree, playable[k]));
      const changes = new Map(hung.map((tree, k) => [tree, playable[k]]).filter(([tree, next]) => !isSame(tree.given, next)));
      const isDone = give(changes, all);
      // Whoever asks meanwhile, or as soon as it is done, knows how they are.
      for (const { supervisor } of hung) supervisor.tellState(true);
      await isDone;
      for (const { supervisor } of changes.keys()) supervisor.tellState(true);
    },
    /** Resolves when its lights are free. */
    async close(id) {
      const tree = trees.get(id);
      if (!tree) return;
      trees.delete(id);
      tree.flashMonitor.close();
      const goings = noteLeaving(tree, tree.given);
      try {
        tree.closed = tree.supervisor.close(entry => goings.find(({ string }) => sameLights(string, entry))?.gone());
        await tree.closed;
      } finally {
        for (const one of goings) one.gone();
      }
    },
    /** Whether an effect flashes on a tree (drawing/flash-check.js); null if the tree was closed or opened anew
     * meanwhile. */
    checkFlashing(id, what) {
      const tree = trees.get(id), opened = tree?.opened;
      return tree ? checkFlashing(what, tree.layout, () => trees.get(id)?.opened !== opened) : null;
    },
  };
}
