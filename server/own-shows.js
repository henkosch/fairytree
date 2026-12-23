/* What somebody made, for all trees of the home: profiles, recipes, groups and
 * own effects, with their videos. The catalogue (player/effects.js) hears of
 * every change here. What a tree shows just then goes on under its new name.
 */
import { find, isMeasuring, setOwn, shows } from '../player/effects.js';
import { asShow, openBook } from '../web/shared/book.js';
import { same } from '../web/shared/settings.js';
import { log } from '../common/log.js';
import { clipsOf, dropClip, saveClip } from './clips.js';
import { openOwnMeasuring } from './flashing.js';
import { openLine } from './line.js';
import { openOwnEffects } from './own-effects.js';

/**
 * store      the home's data folder
 * version    of the program: own effects are tried anew with every one
 * trees()    those in use (tree.js)
 * layouts()  one for each kind of tree: own effects are tried on all of them
 * marks      a Map of tree -> which of our effects flash on it
 */
export function openOwnShows({ store, version, trees, layouts, marks }) {
  const kept = { profiles: store.read('profiles'), recipes: store.read('recipes') };
  const allMarks = () => [...new Set([...marks.values()].flat())];
  const written = openOwnEffects({
    store, program: version, layouts,
    changed(id) {
      tellCatalogue();
      for (const tree of trees()) tree.effectChanged(id);
    },
  });
  // The book asks the catalogue, so that has to know them first.
  setOwn({ ...kept, effects: written.shows(), marks: allMarks() });
  const book = openBook({ groups: store.read('favourites'), ...kept }, { find, shows, save });
  const measuring = openOwnMeasuring({ book, flashesAnywhere, isMeasuring });

  function tellCatalogue() {
    setOwn({ profiles: book.profiles(), recipes: book.recipes(), effects: written.shows(), marks: allMarks() });
  }
  function save(what) {
    if (what === 'groups') return store.write('favourites', book.kept());
    tellCatalogue();
    return store.write(what, book[what]());
  }
  async function measureOnAll(id, params, seconds, rest) {
    await null;                  // while the trees are being opened: until all are there
    for (const tree of trees()) if (await tree.flashes(id, params, seconds, rest)) return true;
    return false;
  }
  const inTurn = openLine();
  /** Resolves to whether something flashes on any of the trees. */
  function flashesAnywhere(id, params, seconds, rest, tuning) {
    return inTurn(id, () => measureOnAll(id, params, seconds, rest), { tuning });
  }

  const clips = () => store.folder('clips');
  const ids = () => [...book.profiles(), ...book.recipes(), ...written.shows()].map(own => own.id);
  /** What each tree plays just now, before something about it changes. */
  const playingNow = () => trees().map(tree => ({ tree, playing: tree.playing(), ...tree.shown() }));
  /** Whether a show is the picture that plays. */
  function isPicture(id, playing) {
    const { effect, params } = find(id);
    return effect.id === playing.effect && same({ ...effect.defaults, ...params }, playing.settings);
  }

  return {
    book, written, tellCatalogue,
    /** Whether a show flashes on any tree, see openOwnMeasuring. */
    flashes: measuring.flashes,
    measure: measuring.measure,
    /** Other trees: whatever was measured is measured again. */
    forgetMeasured: measuring.forget,

    /** For the state: what there is. `playing` is the effect that plays. */
    state: playing => ({
      favourites: book.group().shows,
      groups: book.groups(),
      profiles: book.profiles(),
      recipes: book.recipes(),
      ...written.state(playing),
      marks: allMarks(),
    }),
    /** Which of them have a video: { id: when it was made }. */
    clips: () => (ids().length ? clipsOf(ids(), clips()) : {}),
    has: id => ids().includes(id),
    saveClip: (request, id) => saveClip(request, id, clips()),

    /** Puts a show into a group or takes it out. False if there is no such group or show. */
    star(id, on, group) {
      if (!book.star(id, on, group)) return false;
      log(on ? 'favourite' : 'not favourite', id);
      return true;
    },
    /** A new profile or changes to one. Returns its id, null if it makes no sense. */
    saveProfile(profile) {
      const before = playingNow(), paramsOf = id => book.profiles().find(one => one.id === id)?.params;
      const old = paramsOf(profile.id), id = book.saveProfile(profile);
      if (!id) return null;
      log('profile', id, 'saved');
      // With other settings its film is not true any more.
      if (old && !same(old, paramsOf(id))) dropClip(id, clips());
      for (const { tree, playing, id: shown, params } of before) {
        if (id === shown) {
          // The profile that plays was changed. What was tuned on top of it since then stays.
          tree.goOnAs(id, Object.keys(params).length ? asShow(playing.settings, find(id)) : {});
        } else if (playing && find(shown).effect.id === playing.effect && isPicture(id, playing)) {
          // The tree shows just this already.
          tree.goOnAs(id);
        }
      }
      measuring.measure();
      return id;
    },
    /** The same for a recipe. */
    saveRecipe(recipe) {
      const before = playingNow(), id = book.saveRecipe(recipe);
      if (!id) return null;
      log('recipe', id, 'saved');
      const { layers } = find(id).params.recipe;
      for (const { tree, playing } of before) {
        const { recipe: shown } = playing?.settings ?? {};
        if (shown && same(shown.layers, layers)) tree.goOnAs(id);
      }
      measuring.measure();
      return id;
    },
    /** Removes a profile, a recipe or a group. False if there is no such thing. */
    remove(id) {
      const before = playingNow().filter(one => one.id === id);
      if (!book.remove(id)) return false;
      log('removed', id);
      dropClip(id, clips());
      // The picture stays: from now on it is the effect with these settings.
      for (const { tree, playing: { effect, settings } } of before) tree.goOnAs(effect, asShow(settings, find(effect)));
      return true;
    },
    close() {
      written.close();
      measuring.close();
    },
  };
}
