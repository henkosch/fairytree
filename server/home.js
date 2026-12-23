/* The home: its trees, and what they share. With one tree there is no trace of
 * there being more (tree-list.js).
 *
 * Every tree has the same rights. That the first one keeps its files where a home
 * with one tree always had them is known here (belongings) and in the list, and
 * nowhere else.
 */
import { hide, log } from '../common/log.js';
import { openFlashingRule } from './lights.js';
import { copyOnTree, effectsInUse } from './effects-on-tree.js';
import { openOwnShows } from './own-shows.js';
import { sameLights } from './points.js';
import { openJobs } from './scan-jobs.js';
import { openStrings } from './strings.js';
import { openTree } from './tree.js';
import { FIRST_TREE, MOST_TREES, openTreeList } from './tree-list.js';

export { FIRST_TREE };

/**
 * store     the data folder (store.js)
 * version   of the program
 * plays     whether the lights are played from here
 *
 * @typedef {Awaited<ReturnType<typeof openHome>>} Home
 */
export async function openHome(store, { version, plays }) {
  const list = openTreeList(store), flashingRule = openFlashingRule(store);
  /** Those in use, in the order of the list. One that cannot be opened is missing here. */
  const trees = [];
  const stringsOf = new Map(), marksOf = new Map();          // tree -> its strings; which of our effects flash on it
  const treeOf = id => trees.find(tree => tree.id === id);
  const jobs = openJobs();

  // The catalogue has to be there before anything else asks for a show.
  stringsOf.set(FIRST_TREE, openStrings(store));
  await effectsInUse.use(stringsOf.get(FIRST_TREE).layout());
  for (const { id } of list.all()) marksOf.set(id, list.storeOf(id).read('flashing').flashing || []);
  const own = openOwnShows({ store, version, trees: () => [...trees], layouts, marks: marksOf });

  /** Each layout once: two trees that are not set up yet are the same. */
  function layouts() {
    const all = [...stringsOf.values()].map(strings => strings.layout());
    return [...new Map(all.map(layout => [JSON.stringify(layout), layout])).values()];
  }
  /** Addresses and ids stay out of the log. */
  function keepPrivate() {
    const all = [...stringsOf.values()].flatMap(strings => strings.all());
    hide(all.flatMap(({ address, id }) => [address, id]));
  }

  /** What is different from tree to tree, see openTree. */
  function belongings(id) {
    const isFirst = id === FIRST_TREE, itsStore = list.storeOf(id);
    const strings = stringsOf.get(id) ?? openStrings(itsStore);
    return {
      store: itsStore,
      strings,
      lightsFile: isFirst ? 'settings' : 'tree',
      book: isFirst ? own.book : withOwnTurns(own.book, itsStore),
      effects: isFirst ? effectsInUse : copyOnTree(strings.layout()),
      label: isFirst ? '' : `tree ${id}, `,
    };
  }
  /** What all of them share, see openTree. */
  const sharedWith = id => ({
    flashing: {
      mayFlash: flashingRule.allowed,
      wouldFlash: own.wouldFlash,
      onNewTree: own.checkAgain,
      onMarks(ids) {
        if (!stringsOf.has(id)) return;          // it was removed in the meantime
        marksOf.set(id, ids);
        own.tellCatalogue();
      },
    },
    ownEffects: {
      codeOf: own.written.code,
      tryAgain: own.written.again,
      mistake: ({ id: effect, version: made, problem }) => own.written.failed(effect, made, problem),
      stuck: ({ id: effect, version: made }) => own.written.ban(effect, made),
    },
    otherTrees: {
      whoHas: string => whoHas(string, id),
      planTakingOff: strings => planTakingOff(strings, id),
      onStrings: keepPrivate,
    },
    jobs,
  });

  /** The other tree that has these lights: { id, blink() }, or nothing. Simulated ones are nobody's. */
  function whoHas(string, exceptOn) {
    if (!string.address && !string.id) return undefined;
    for (const tree of trees.filter(other => other.id !== exceptOn)) {
      const i = tree.strings().findIndex(other => sameLights(other, string));
      if (i >= 0) return { id: tree.id, blink: () => tree.blink(i) };
    }
    return undefined;
  }
  /** The plans to take strings off the other trees, of those that have any. */
  function planTakingOff(strings, exceptOn) {
    const real = strings.filter(string => string.address || string.id);
    return trees.filter(other => other.id !== exceptOn).map(tree => tree.planWithout(real)).filter(Boolean);
  }

  /** Opens a tree, all in one go. One that fails is left out, and the others never notice. */
  function open(id) {
    try {
      const its = belongings(id);
      stringsOf.set(id, its.strings);
      keepPrivate();
      const tree = openTree(id, { ...its, ...sharedWith(id) });
      // The files may have been changed by hand: two players on one string would only fight over it.
      const doubles = its.strings.own().filter(string => whoHas(string, id));
      if (doubles.length) {
        const which = doubles.length === 1 ? 'one of its strings is' : `${doubles.length} of its strings are`;
        log(`tree ${id}: ${which} on another tree too, and taken off this one`);
        const plan = tree.planWithout(doubles);
        its.store.writeAll(plan.changes);
        plan.use();
      }
      trees.push(tree);
      return tree;
    } catch (e) {
      // Without the first one nothing would be left of the home.
      if (id === FIRST_TREE) throw e;
      log(`tree ${id} cannot be used:`, e.stack);
      stringsOf.delete(id);
      marksOf.delete(id);
      return null;
    }
  }
  const play = tree => tree.play().catch(e => log(`tree ${tree.id} is not played:`, e.stack));

  for (const { id } of list.all()) open(id);
  own.checkAll();

  return {
    own, treeOf,
    trees: () => [...trees],
    /** What the list says, also about trees that could not be opened: [{ id, name }]. */
    listed: list.all,
    hasRoom: () => list.all().length < MOST_TREES,
    /** `sample`: what it is made of (copyOf in web/shared/screen.js). It gets a copy: its look, and the places
     * of the sample's LEDs until it has lights of its own. Returns the tree, null if it cannot be opened. */
    add(name, sample) {
      const id = list.makeFolder();
      if (sample) for (const what of ['look', 'layout']) list.storeOf(id).write(what, sample[what]);
      list.add(id, name);
      const tree = open(id);
      if (tree) log('a tree more:', id);
      if (tree && plays) play(tree);
      own.written.again();
      return tree;
    },
    rename: list.rename,
    /** Its lights get their own mode back. Its folder stays. */
    async remove(tree) {
      list.remove(tree.id);
      trees.splice(trees.indexOf(tree), 1);
      stringsOf.delete(tree.id);
      marksOf.delete(tree.id);
      own.tellCatalogue();
      await tree.close();
      // What flashed on that one only does not flash any more.
      own.checkAgain();
      own.written.again();
      log(`tree ${tree.id} removed, its files stay in`, list.pathOf(tree.id));
    },
    mayFlash: flashingRule.allowed,
    /** One answer for the whole home. Resolves when nothing plays any more that may not. */
    async allowFlashing(allowed) {
      flashingRule.allow(allowed);
      log('flashing', allowed ? 'allowed' : 'never');
      if (!allowed) await Promise.all(trees.map(tree => tree.calm()));
    },
    /** The files of our effects have changed. */
    renew() {
      for (const tree of trees) tree.renew();
    },
    /** Starts the players of all trees. */
    play: () => Promise.all(trees.map(play)),
    async close() {
      own.close();
      jobs.close();
      await Promise.all(trees.map(tree => tree.close()));
    },
  };
}

/** The groups are the home's, but which one takes turns is every tree's own business.
 * For the first tree that is kept with the groups, for others in their tree.json. */
function withOwnTurns(book, store) {
  let { rotate, group } = store.read('tree');
  return {
    ...book,
    rotation: () => ({ on: !!rotate, group: (book.group(group) ?? book.group()).id }),
    setRotation(on, wanted) {
      rotate = on;
      group = book.group(wanted)?.id;
      store.write('tree', { ...store.read('tree'), rotate, group });
    },
  };
}
