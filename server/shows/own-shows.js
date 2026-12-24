/* What somebody made, for all trees of the home: profiles, recipes, groups and
 * own effects, with their videos. The catalogue (catalogue.js) hears of
 * every change here. What a tree shows just then goes on under its new name.
 */
import { find, isMeasuring, setOwn, shows } from './catalogue.js';
import { asShow, openBook } from '../../effects/engine/catalogue/book.js';
import { same } from '../../effects/engine/catalogue/settings.js';
import { openOwnFlashChecks } from '../../shared/own-flash-checks.js';
import { log } from '../../shared/node/log.js';
import { clipsOf, dropClip, saveClip, sweepClips } from './clips.js';
import { openSerialQueue } from '../lib/serial-queue.js';
import { openOwnEffects } from './own-effects.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

/**
 * store      the home's data folder
 * version    of the program: own effects are tried anew with every one
 * player     tries them (docs/architecture/player-api.md)
 * trees()    those in use (trees/tree.js)
 * layouts()  one for each kind of tree: own effects are tried on all of them
 * marks      a Map of tree -> which of our effects flash on it, { flashing, isUnchecked } (openFlashChecks in
 *            playback/flash-checks.js)
 */
export function openOwnShows({ store, version, player, trees, layouts, marks }) {
  const kept = { profiles: store.read('profiles'), recipes: store.read('recipes') };
  const allMarks = () => [...new Set([...marks.values()].flatMap(({ flashing }) => flashing))];
  const isUnchecked = id => [...marks.values()].some(one => one.isUnchecked(id));
  const ownEffects = openOwnEffects({
    store, version, player, layouts,
    changed(id) {
      // Profiles of it draw something else now.
      book.forgetMeasured(id);
      checks.checkAll();
      tellCatalogue();
      for (const tree of trees()) tree.effectChanged(id);
    },
  });
  // The book asks the catalogue, so that has to know them first.
  setOwn({ ...kept, effects: ownEffects.shows(), marks: allMarks(), isUnchecked });
  const versionOf = id => ownEffects.code(id)?.version ?? '';
  const book = openBook({ groups: store.read('favourites'), ...kept }, { find, shows, save, note });
  const checks = openOwnFlashChecks({ book, checkEverywhere, isMeasuring, versionOf, log });

  const notesOf = what => openSaveWithRetry(() => store.write(what, book[what]()));
  const notes = { profiles: notesOf('profiles'), recipes: notesOf('recipes') };

  function tellCatalogue() {
    const lists = { profiles: book.profiles(), recipes: book.recipes(), effects: ownEffects.shows() };
    setOwn({ ...lists, marks: allMarks(), isUnchecked });
  }
  function save(what) {
    if (what === 'groups') return store.write('favourites', book.kept());
    tellCatalogue();
    store.write(what, book[what]());
    return notes[what].isKept();
  }
  /** What was found out about them. If that cannot be kept it holds all the same, and is saved later. */
  function note(what) {
    tellCatalogue();
    notes[what].tryIt();
  }
  /** Changes the book. If that cannot be kept the book is as before, and the catalogue has to be, too. */
  function changeBook(change) {
    try {
      const result = change();
      for (const tree of trees()) tree.momentsChanged();
      return result;
    } catch (e) {
      tellCatalogue();
      throw e;
    }
  }
  async function checkOnEach(id, params, how) {
    await null;                  // while the trees are being opened: until all are there
    for (const tree of trees()) if (await tree.check(id, params, how)) return true;
    return false;
  }
  const inTurn = openSerialQueue();
  /** Resolves to whether an effect flashes on any of the trees, see playback/flash-checks.js. */
  function checkEverywhere(id, params, { tuning, ...how }) {
    return inTurn(id, () => checkOnEach(id, params, how), { tuning });
  }

  const clips = store.pathOf('clips');
  sweepClips(clips);
  const ids = () => [...book.profiles(), ...book.recipes(), ...ownEffects.shows()].map(own => own.id);
  /** What each tree plays just now, before something about it changes. */
  const playingNow = () => trees().map(tree => ({ tree, playing: tree.playing(), ...tree.shown() }));
  /** Whether a show is the picture that plays. */
  function isPicture(id, playing) {
    const { effect, params } = find(id);
    return effect.id === playing.effect && same({ ...effect.defaults, ...params }, playing.settings);
  }

  return {
    book, tellCatalogue,
    /** The effects somebody wrote as files (own-effects.js). */
    effects: ownEffects,
    /** Whether a show flashes on any tree, see openOwnFlashChecks. */
    wouldFlash: checks.wouldFlash,
    isCalm: checks.isCalm,
    checkAll: checks.checkAll,
    /** A show that seemed harmless flashes all the same on this tree, tuned with `params`. */
    flashesAfterAll(show, params, tree) {
      const { id } = show;
      log('flashes after all:', id);
      checks.flashesAfterAll(show, params);
      // With these settings only: there is no card that could carry a mark.
      if (Object.keys(params).length) return;
      if (ownEffects.code(id)) ownEffects.flashesAfterAll(id);
      else if (ids().includes(id)) book.flashesAfterAll(id);
      else tree.markFlashing(id);
      tellCatalogue();
    },
    /** The trees are others now: whatever was checked is checked again. */
    checkAgain: checks.forget,

    /** For the state: what there is. `playing` is the effect that plays. */
    state: playing => ({
      favourites: book.group().shows,
      groups: book.groups(),
      profiles: book.profiles(),
      recipes: book.recipes(),
      ...ownEffects.state(playing),
      marks: allMarks(),
    }),
    /** Which of them have a video: { id: when it was made }. */
    clips: () => (ids().length ? clipsOf(ids(), clips) : {}),
    has: id => ids().includes(id),
    saveClip: (request, id) => saveClip(request, id, clips, store.mayWrite),

    /** Puts a show into a group or takes it out. False if there is no such group or show. */
    star(id, on, group) {
      if (!book.star(id, on, group)) return false;
      log(on ? 'favourite' : 'not favourite', id);
      return true;
    },
    /** A new profile or changes to one. Returns its id, null if it makes no sense. */
    saveProfile(profile) {
      const before = playingNow(), paramsOf = id => book.profiles().find(one => one.id === id)?.params;
      const old = paramsOf(profile.id), id = changeBook(() => book.saveProfile(profile));
      if (!id) return null;
      log('profile', id, 'saved');
      // With other settings its film is not true any more.
      if (old && !same(old, paramsOf(id))) dropClip(id, clips);
      for (const { tree, playing, id: shown, params } of before) {
        if (id === shown) {
          // The profile that plays was changed. What was tuned on top of it since then stays.
          tree.goOnAs(id, Object.keys(params).length ? asShow(playing.settings, find(id)) : {});
        } else if (playing && find(shown).effect.id === playing.effect && isPicture(id, playing)) {
          // The tree shows just this already.
          tree.goOnAs(id);
        }
      }
      checks.checkAll();
      return id;
    },
    /** The same for a recipe. */
    saveRecipe(recipe) {
      const before = playingNow(), id = changeBook(() => book.saveRecipe(recipe));
      if (!id) return null;
      log('recipe', id, 'saved');
      const { layers } = find(id).params.recipe;
      for (const { tree, playing } of before) {
        const { recipe: shown } = playing?.settings ?? {};
        if (shown && same(shown.layers, layers)) tree.goOnAs(id);
      }
      checks.checkAll();
      return id;
    },
    /** Removes a profile, a recipe or a group. False if there is no such thing. */
    remove(id) {
      const before = playingNow().filter(one => one.id === id);
      if (!changeBook(() => book.remove(id))) return false;
      log('removed', id);
      dropClip(id, clips);
      // The picture stays: from now on it is the effect with these settings.
      for (const { tree, playing: { effect, settings } } of before) tree.goOnAs(effect, asShow(settings, find(effect)));
      return true;
    },
    close() {
      ownEffects.close();
      checks.close();
      for (const one of Object.values(notes)) one.close();
    },
  };
}
