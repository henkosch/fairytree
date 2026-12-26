/* The home: its trees, and what they share. With one tree there is no trace of
 * there being more (tree-list.js).
 *
 * Every tree has the same rights. That the first one keeps its files where a home
 * with one tree always had them is known here (belongings) and in the list, and
 * nowhere else.
 */
import { hideLights, log } from '../../shared/node/log.js';
import { isReal, sameLights } from '../../shared/same-lights.js';
import { openFlashingRule, openFrameRate } from '../playback/brightness-flashing-frame-rate.js';
import { find } from '../shows/catalogue.js';
import { migrateOldMusic } from './old-music-migration.js';
import { openEventChannel } from '../lib/event-channel.js';
import { need } from '../lib/http.js';
import { openOwnShows } from '../shows/own-shows.js';
import { openLightShows } from '../light-shows/light-shows.js';
import { openJobs } from '../scan/scan-jobs.js';
import { sweepScans } from '../scan/scan-videos.js';
import { openSoundTopic } from '../inputs/sound-meter.js';
import { openMicrophoneDevices } from '../inputs/microphone-devices.js';
import { saveInto, tryToKeep } from '../storage/store.js';
import { openStrings } from './strings.js';
import { openTree } from './tree.js';
import { FIRST_TREE, MOST_TREES, openTreeList } from './tree-list.js';

export { FIRST_TREE };

/** Where a tree keeps its brightness and what goes with it, and whether a group takes turns. */
const filesOf = id => (
  id === FIRST_TREE ? { lightsFile: 'settings', turnsFile: 'favourites' } : { lightsFile: 'tree', turnsFile: 'tree' }
);

/**
 * dataFolder  its files (storage/store.js)
 * version   of the program
 * plays     whether the lights are played from here
 * player    what brings all that to the lights (docs/architecture/player-api.md). It goes on when the home is opened
 *           anew, and does not know of that: it is told everything once more
 *
 * @typedef {ReturnType<typeof openHome>} Home
 */
export function openHome(dataFolder, { version, plays, player }) {
  let isOpen = true;
  // Whatever still goes on here after another home was opened with other files must not write into them.
  const store = dataFolder.forNow(() => isOpen);
  const list = openTreeList(store);
  // Only those in use look after their scans themselves (scan/scan-videos.js).
  for (const id of list.removed()) sweepScans(list.storeOf(id));
  // Before anything is said about them.
  for (const { id } of list.all()) hideLights(list.storeOf(id).read('strings'));
  // Before anybody reads whether a group takes turns.
  for (const { id } of list.all()) migrateOldMusic(list.storeOf(id), filesOf(id));
  const flashingRule = openFlashingRule(store), frameRate = openFrameRate(store);
  /** Those in use, in the order of the list. One that cannot be opened is missing here. */
  const trees = [];
  // tree -> its strings; what onMarks said (playback/flash-checks.js)
  const stringsOf = new Map(), marksOf = new Map();
  const treeOf = id => trees.find(tree => tree.id === id);
  const jobs = openJobs(), microphones = openMicrophoneDevices(), sound = openSoundTopic({ microphones });
  const channel = openEventChannel();

  stringsOf.set(FIRST_TREE, openStrings(store));
  for (const { id } of list.all()) {
    marksOf.set(id, { flashing: list.storeOf(id).read('flashing').flashing || [], isUnchecked: () => false });
  }
  const own = openOwnShows({ store, version, player, trees: () => [...trees], layouts, marks: marksOf });

  const lightShows = openLightShows({
    store, version, plays, draw: player.drawLightShow, find, codeOf: own.effects.code, mayFlash: flashingRule.allowed,
    presence: channel.presence,
  });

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
      lightsFile: filesOf(id).lightsFile,
      book: isFirst ? own.book : withOwnTurns(own.book, itsStore),
      label: isFirst ? '' : `tree ${id}, `,
    };
  }
  /** What all of them share, see openTree. */
  const sharedWith = id => ({
    player,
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
    },
    otherTrees: {
      whoHas: string => whoHas(string, id),
      strings: () => trees.filter(other => other.id !== id).map(tree => ({ id: tree.id, strings: tree.strings() })),
      planTakingOff: strings => planTakingOff(strings, id),
    },
    tellStrings,
    hideAddresses,
    jobs,
    fps: frameRate.fps,
    microphones,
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
  /** The id of the other tree that has these lights, or nothing. */
  function whoHas(string, exceptOn) {
    const hasThem = tree => tree.id !== exceptOn && tree.strings().filter(isReal).some(other => sameLights(other, string));
    return trees.find(hasThem)?.id;
  }
  /** The plans to take strings off the other trees, of those that have any. */
  function planTakingOff(strings, exceptOn) {
    const real = strings.filter(isReal);
    return trees.filter(other => other.id !== exceptOn).map(tree => tree.planWithout(real)).filter(Boolean);
  }

  /** Tells the player what hangs on the trees now. Resolves when it plays on them. Another home may be open by the time
   * somebody here comes to it: then these are not its strings any more. */
  async function tellStrings() {
    if (plays && isOpen) await player.setStrings(Object.fromEntries(trees.map(tree => [tree.id, tree.allStrings()])));
  }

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
        // If that cannot be saved they stay here for now, and the player leaves them out: it sees that they are doubles.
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
      player.closeTree(id);
      return null;
    }
  }
  /** Has all trees played on their lights. */
  function play() {
    for (const tree of trees) tree.allowPictures();
    return tellStrings();
  }

  /** Ends what belongs to no tree. */
  function endShared() {
    lightShows.close();
    own.close();
    jobs.close();
    channel.closeAll();
    sound.close();
  }

  for (const { id } of list.all()) open(id);
  own.checkAll();

  return {
    own, treeOf,
    /** The shows written to a song (light-shows/light-shows.js). */
    lightShows,
    trees: () => [...trees],
    /** What the list says, also about trees that could not be opened: [{ id, name }]. */
    listed: list.all,
    hasRoom: () => list.all().length < MOST_TREES,
    /** `sample`: what it is made of (copyOf in shared/tree-choice.js). It gets a copy: its look, and the places
     * of the sample's LEDs until it has lights of its own. Returns the tree, null if it cannot be opened. */
    add(name, sample) {
      const id = list.makeFolder();
      if (sample) for (const what of ['look', 'layout']) list.storeOf(id).write(what, sample[what]);
      list.add(id, name);
      const tree = open(id);
      if (tree) log('a tree more:', id);
      if (tree && plays) {
        tree.allowPictures();
        tellStrings();
      }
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
      // Another string may have been waiting for a part of its controllers.
      await tellStrings();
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
    /** What a page gets by itself. `what` lists the names of topics, those in shared/event-messages.js; { fps, isOne, who } as
     * in lib/event-channel.js. */
    watch({ tree, what, ...how }) {
      // Only the computer that plays the lights listens to the devices.
      need(plays || !what.includes('sound'), 409, 'no players');
      const topics = {
        pictures: tree.pictures,         // what covers the show on this tree
        heard: tree.heard,               // what its effect moves to
        sound,                           // what the microphone devices say
        light_show: lightShows.topic,    // which one plays, and which devices play its music
      };
      return channel.watch({ topics: what.map(name => topics[name]), ...how });
    },
    /** Which pages are there (lib/presence.js). */
    presence: channel.presence,
    /** Whoever watches has to ask again, and is asked for the password. */
    endWatching: channel.closeAll,
    fps: frameRate.fps,
    /** So many pictures a second at most, on all trees from now on. */
    setFps(fps) {
      frameRate.set(fps);
      log('at most', fps, 'frames/s');
      for (const tree of trees) tree.followFps();
    },
    play,
    /** What the player has to say (docs/architecture/player-api.md). */
    hear(event) {
      const { type, id, version: made, problem } = event;
      if (type === 'effectFailed') own.effects.failed(id, made, problem);
      else if (type === 'effectBlocked') own.effects.ban(id, made);
      else treeOf(event.tree)?.hear(event);
    },
    /** Keeps at once what waits to be kept. */
    saveNow() {
      for (const tree of trees) tree.saveNow();
    },
    /** Ends everything here, but not in the player: whoever opens the home anew goes on with it. Nothing is written any
     * more. Whoever watches has to ask again: the pictures are told to the next home. */
    letGo() {
      isOpen = false;
      endShared();
      for (const tree of trees) tree.letGo();
    },
    async close() {
      endShared();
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
