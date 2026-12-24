/* The home: its trees, and what they share. With one tree there is no trace of
 * there being more (tree-list.js).
 *
 * Every tree has the same rights. That the first one keeps its files where a home
 * with one tree always had them is known here (belongings) and in the list, and
 * nowhere else.
 */
import { hide, log } from '../shared/node/log.js';
import { findDrivers } from '../player/drivers/index.js';
import { find } from '../player/effects.js';
import { openFlashingRule, openFrameRate } from './brightness.js';
import { openMessageStreams } from './message-stream.js';
import { isAside, setAside } from './overlaps.js';
import { openOwnShows } from './own-shows.js';
import { sameLights } from './points.js';
import { openJobs } from './scan-jobs.js';
import { sweepScans } from './scan-videos.js';
import { openSoundTopic } from './sound-meter.js';
import { openSoundPort } from './sound-port.js';
import { saveInto, tryToKeep } from './store.js';
import { openStrings } from './strings.js';
import { openTree } from './tree.js';
import { FIRST_TREE, MOST_TREES, openTreeList } from './tree-list.js';

export { FIRST_TREE };
/** All kinds of lights, known as soon as anything is played. They stay the same if the home is opened anew. */
let drivers = [];
/** Simulated strings are nobody's. */
export const isReal = ({ driver }) => driver !== 'simulated';
const hideLights = strings => hide(strings.flatMap(({ address, id }) => [address, id]));

/**
 * dataFolder  its files (store.js)
 * version   of the program
 * plays     whether the lights are played from here
 *
 * @typedef {ReturnType<typeof openHome>} Home
 */
export function openHome(dataFolder, { version, plays }) {
  let isOpen = true;
  // Whatever still goes on here after another home was opened with other files must not write into them.
  const store = dataFolder.forNow(() => isOpen);
  const list = openTreeList(store);
  // Only those in use look after their scans themselves (scan-videos.js).
  for (const id of list.removed()) sweepScans(list.storeOf(id));
  // Before anything is said about them.
  for (const { id } of list.all()) hideLights(list.storeOf(id).read('strings'));
  const flashingRule = openFlashingRule(store), frameRate = openFrameRate(store);
  /** Those in use, in the order of the list. One that cannot be opened is missing here. */
  const trees = [];
  const stringsOf = new Map(), marksOf = new Map();          // tree -> its strings; what onMarks said (flashing.js)
  const treeOf = id => trees.find(tree => tree.id === id);
  const jobs = openJobs(), soundPort = openSoundPort(), sound = openSoundTopic({ soundPort });
  const streams = openMessageStreams();

  stringsOf.set(FIRST_TREE, openStrings(store));
  for (const { id } of list.all()) {
    marksOf.set(id, { flashing: list.storeOf(id).read('flashing').flashing || [], isUnchecked: () => false });
  }
  const own = openOwnShows({ store, version, trees: () => [...trees], layouts, marks: marksOf });

  /** Each layout once: two trees that are not set up yet are the same. */
  function layouts() {
    const all = [...stringsOf.values()].map(strings => strings.layout());
    return [...new Map(all.map(layout => [JSON.stringify(layout), layout])).values()];
  }
  /** The addresses and ids of all lights stay out of the log. */
  function hideAddresses() {
    for (const strings of stringsOf.values()) hideLights(strings.all());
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
      label: isFirst ? '' : `tree ${id}, `,
    };
  }
  /** What all of them share, see openTree. */
  const sharedWith = id => ({
    flashing: {
      mayFlash: flashingRule.allowed,
      wouldFlash: own.wouldFlash,
      isCalm: own.isCalm,
      flashesAfterAll: seen => flashesAfterAll(id, seen),
      version,
      onNewTree: checkAgain,
      onMarks(marks) {
        if (!stringsOf.has(id)) return;          // it was removed in the meantime
        marksOf.set(id, marks);
        own.tellCatalogue();
      },
    },
    ownEffects: {
      codeOf: own.effects.code,
      tryAgain: own.effects.again,
      mistake: ({ id: effect, version: made, problem }) => own.effects.failed(effect, made, problem),
      stuck: ({ id: effect, version: made }) => own.effects.ban(effect, made),
    },
    otherTrees: {
      whoHas: string => whoHas(string, id),
      strings: () => trees.filter(other => other.id !== id).map(tree => ({ id: tree.id, strings: tree.strings() })),
      planTakingOff: strings => planTakingOff(strings, id),
      toPlay: () => toPlay(id),
      playFreed,
    },
    hideAddresses,
    jobs,
    fps: frameRate.fps,
    soundPort,
  });

  /** The trees are others now: what flashes on any of them has to be found out anew. */
  function checkAgain() {
    own.checkAgain();
    for (const tree of trees) tree.lookAgain();
  }
  /** A show that seemed harmless was seen to flash, on this tree. It counts for all, and is taken off all of them. */
  function flashesAfterAll(treeId, { id, params }) {
    try {
      own.flashesAfterAll(find(id), params, treeOf(treeId));
    } finally {
      // Also if the disk is full, and the answer cannot be kept.
      for (const tree of trees) tree.lookAgain();
    }
  }
  /** The other tree that has these lights: { id, blink() }, or nothing. */
  function whoHas(string, exceptOn) {
    if (!isReal(string)) return undefined;
    for (const tree of trees.filter(other => other.id !== exceptOn)) {
      const i = tree.strings().findIndex(other => sameLights(other, string));
      if (i >= 0) return { id: tree.id, blink: () => tree.blink(i) };
    }
    return undefined;
  }
  /** The plans to take strings off the other trees, of those that have any. */
  function planTakingOff(strings, exceptOn) {
    const real = strings.filter(isReal);
    return trees.filter(other => other.id !== exceptOn).map(tree => tree.planWithout(real)).filter(Boolean);
  }

  /** The strings of a tree for its supervisor, see overlaps.js. */
  function toPlay(id) {
    const all = setAside(trees.map(tree => stringsOf.get(tree.id).all()), drivers);
    return all[trees.findIndex(tree => tree.id === id)];
  }
  /** Something has been taken off a tree: whatever it was in the way of is played now. */
  const playFreed = () => Promise.all(trees.map(tree => tree.playFreed()));

  /** Opens a tree, all in one go. One that fails is left out, and the others never notice. */
  function open(id) {
    try {
      const its = belongings(id);
      stringsOf.set(id, its.strings);
      hideAddresses();
      const tree = openTree(id, { ...its, ...sharedWith(id) });
      // The files may have been changed by hand: two players on one string would only fight over it.
      const doubles = its.strings.own().filter(string => whoHas(string, id));
      if (doubles.length) {
        const which = doubles.length === 1 ? 'one of its strings is' : `${doubles.length} of its strings are`;
        const plan = tree.planWithout(doubles);
        // If that cannot be saved they stay here for now, and nobody plays on them (overlaps.js).
        tryToKeep(() => {
          its.store.writeAll(plan.changes);
          plan.use();
          log(`tree ${id}: ${which} on another tree too, and taken off this one`);
        });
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
  async function play(tree, ...running) {
    try {
      // What is wrong with one of them the supervisor says. Players that go on are not to wait for anything.
      if (!drivers.length) drivers = await findDrivers(() => {});
      await tree.play(...running);
    } catch (e) {
      log(`tree ${tree.id} is not played:`, e.stack);
    }
  }
  /** The supervisors of this home as it was before go on: a Map of tree -> supervisor (letGo). Lights may hang on
   * another tree now, or on none: first they are let go where they were. */
  function goOnWith(running) {
    const letGoOf = ([id, supervisor]) => {
      const tree = treeOf(id);
      if (!tree) return supervisor.close();
      // In the order they have now, and one that nobody plays on keeps its place: whatever moves up begins anew.
      const stays = old => isAside(old) || toPlay(id).some(string => sameLights(old, string));
      return supervisor.configure(supervisor.entries().filter(stays));
    };
    const areFree = Promise.allSettled([...running].map(letGoOf));
    return Promise.all(trees.map(tree => play(tree, running.get(tree.id), areFree)));
  }

  for (const { id } of list.all()) open(id);
  own.checkAll();

  return {
    own, treeOf,
    trees: () => [...trees],
    /** What the list says, also about trees that could not be opened: [{ id, name }]. */
    listed: list.all,
    hasRoom: () => list.all().length < MOST_TREES,
    /** `sample`: what it is made of (copyOf in web/shared/tree-choice.js). It gets a copy: its look, and the places
     * of the sample's LEDs until it has lights of its own. Returns the tree, null if it cannot be opened. */
    add(name, sample) {
      const id = list.makeFolder();
      if (sample) for (const what of ['look', 'layout']) list.storeOf(id).write(what, sample[what]);
      list.add(id, name);
      const tree = open(id);
      if (tree) log('a tree more:', id);
      if (tree && plays) play(tree);
      own.effects.again();
      return tree;
    },
    rename: list.rename,
    /** Its lights are given back as at the end of the program. Its folder stays. */
    async remove(tree) {
      list.remove(tree.id);
      trees.splice(trees.indexOf(tree), 1);
      stringsOf.delete(tree.id);
      marksOf.delete(tree.id);
      own.tellCatalogue();
      await tree.close();
      await playFreed();
      // What flashed on that one only does not flash any more.
      checkAgain();
      own.effects.again();
      log(`tree ${tree.id} removed, its files stay in`, list.pathOf(tree.id));
    },
    mayFlash: flashingRule.allowed,
    /** One answer for the whole home. Resolves when nothing plays any more that may not. */
    async allowFlashing(allowed) {
      try {
        flashingRule.allow(allowed);
        log('flashing', allowed ? 'allowed' : 'never');
      } finally {
        await Promise.all(trees.map(tree => tree.lookAgain()));
      }
    },
    /** What a page gets by itself: `what` lists 'pictures', what covers the show on this tree, and 'sound', what the
     * microphone devices say; { fps, isOne } as in message-stream.js. */
    watch: ({ tree, what, ...how }) => (
      streams.watch({ topics: what.map(name => ({ pictures: tree.pictures, sound })[name]), ...how })
    ),
    /** Whoever watches has to ask again, and is asked for the password. */
    endWatching: streams.closeAll,
    fps: frameRate.fps,
    /** So many pictures a second at most, on all trees from now on. */
    setFps(fps) {
      frameRate.set(fps);
      log('at most', fps, 'frames/s');
      for (const tree of trees) tree.followFps();
    },
    /** Starts the players of all trees. */
    play: () => Promise.all(trees.map(tree => play(tree))),
    goOnWith,
    /** Keeps at once what waits to be kept. */
    saveNow() {
      for (const tree of trees) tree.saveNow();
    },
    /** Ends everything but the players: a Map of tree -> its supervisor, for the home that goes on with them. Nothing is
     * written any more. Whoever watches has to ask again: the pictures are told to the next home. */
    letGo() {
      isOpen = false;
      own.close();
      jobs.close();
      streams.closeAll();
      sound.close();
      return new Map(trees.map(tree => [tree.id, tree.letGo()]).filter(([, supervisor]) => supervisor));
    },
    async close() {
      own.close();
      jobs.close();
      streams.closeAll();
      sound.close();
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
      const next = book.group(wanted)?.id;
      saveInto(store, 'tree', { rotate: on, group: next });
      rotate = on;
      group = next;
    },
  };
}
