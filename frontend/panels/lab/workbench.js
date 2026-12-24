/* What the lab works on: a recipe that plays while it is changed. It is the
 * parameter `recipe` of the show until it is saved. One of ours is never changed:
 * the first change makes it an effect of one's own.
 *
 *   id       the show, or NEW for one that nobody has saved
 *   recipe   as it is now; null before anything was begun
 *   draft    the key of an unsaved one that was changed (drafts.js), or null
 *   fresh    for one that nobody has changed yet, so it is not kept as long as the lab is open: 'chance' made it,
 *            or it is 'empty'
 *   absence  '' while it plays; 'away' if something else does, and 'refused' if it must not, for it would flash
 */
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { checkRecipe } from '../../../effects/engine/recipes/recipe.js';
import { changesTo, drafts, dropDraft, keepDraft, newDraft, ownWork } from '../../own/drafts.js';
import { freeName, titleOf } from '../../ui/names.js';
import { openHistory } from './history.js';

/** The recipe of a show, whether it was tuned, saved, or is one of ours; null if it is no recipe. */
export const recipeOf = ({ effect, base, params }) => ({ ...effect.defaults, ...base, ...params }).recipe ?? null;
const asSaved = ({ effect, params }) => recipeOf({ effect, base: params });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** A name that none of one's own recipes has. */
export const freeRecipeName = (name, more = []) => freeName(name, [...more, ...ownWork().map(one => one.name)]);

/** `left` is what leave() gave before, or null. It calls tell('shown') when another state plays, tell('refused')
 * when it must not because it would flash, and tell('not kept') when this browser has no room for it. */
export function openWorkbench({ page, tell }, left) {
  let { id = null, recipe = null, draft = null, fresh = '' } = left ?? {};
  let absence = '';
  let isBusy = false; // the lab itself is changing what plays
  const history = openHistory(left?.history);

  const now = () => ({ id, recipe, draft, fresh });
  /** Whether it is one of one's own that was saved. */
  const isSaved = () => id !== NEW && !!find(id)?.name;
  /** What it was before anybody changed it. */
  const original = () => asSaved(find(id));
  const isChanged = () => id === NEW || !same(original(), recipe);

  /** Does something that changes what plays; that is no news then. */
  function quietly(act) {
    isBusy = true;
    try {
      return act();
    } finally {
      isBusy = false;
    }
  }
  /** Plays this state, on the real tree, too. */
  function show(next) {
    recipe = next;
    absence = '';
    tell('shown');
    if (id === NEW && !fresh && !keepDraft((draft ??= newDraft()), next)) tell('not kept');
    const params = same(next, original()) ? {} : { recipe: next };
    if (page.show.now().id === id) return quietly(() => page.show.change(params));
    quietly(() => page.show.play(id, params)).then(isPlaying => {
      if (isPlaying || recipe !== next) return;
      absence = 'refused';
      tell('refused');
    });
  }
  /** One step that can be undone. While `what` is being dragged, all of it is one step. */
  function edit(next, what) {
    history.note(now(), what);
    fresh = '';
    if (id === NEW || isSaved()) return show(next);
    const name = freeRecipeName(titleOf(id), [titleOf(id)]);
    id = NEW;
    draft = null;
    show({ ...next, id: NEW, name });
  }
  /** Goes to a state that undo or redo gave. Says whether there was one. */
  function goTo(state) {
    if (!state) return false;
    // Undone to where it was not there yet: it comes back with "redo".
    if (draft && draft !== state.draft) dropDraft(draft);
    ({ draft, fresh } = state);
    id = find(state.id) ? state.id : NEW;
    show(state.recipe);
    return true;
  }
  const isPlayed = one => one.id === id && same(recipeOf(one), recipe);

  return {
    get now() {
      return now();
    },
    get isBusy() {
      return isBusy;
    },
    get absence() {
      return absence;
    },
    get name() {
      return isSaved() || id === NEW ? recipe.name : titleOf(id);
    },
    get canUndo() {
      return history.canUndo;
    },
    get canRedo() {
      return history.canRedo;
    },
    isSaved,
    isChanged,
    isPlayed,
    original,
    quietly,
    edit,
    /** Whether it is one of ours, which nobody has changed yet. */
    isOurs: () => id !== NEW && !isSaved(),
    editLayer: (k, changes, what) =>
      edit({ ...recipe, layers: recipe.layers.map((one, j) => (j === k ? { ...one, ...changes } : one)) }, what),
    editLayers: layers => edit({ ...recipe, layers }),
    letGo: history.letGo,
    undo: () => goTo(history.undo(now())),
    redo: () => goTo(history.redo(now())),
    /** The same again, after something else has played. */
    playAgain: () => show(recipe),
    /** Begins with another recipe: it plays at once. `key` is that of a draft, `as` a value of `fresh`. One
     * surprise after the other can be undone; `isInstead`: this one takes the place of the last. */
    begin(next, { key = null, as = '', isInstead = false } = {}) {
      if (fresh !== 'chance') history.restart();
      else if (!isInstead) history.note(now());
      id = NEW;
      draft = key;
      fresh = as;
      show({ ...next, id: NEW });
    },
    /** Works on what plays. If it is the same one in another state, that is a step like any other. */
    adopt(one, { isStep = false } = {}) {
      history.restart(isStep ? [...history.states().past, now()] : []);
      ({ id } = one);
      recipe = recipeOf(one);
      draft = id === NEW ? (drafts().find(other => same(other.recipe, recipe))?.key ?? null) : null;
      absence = fresh = '';
    },
    /** Something else plays, or the same again; `why` is what page.show.watch() says. */
    compare(one, why) {
      const isRefused = why === 'flashing' && one.id === id;
      if (isPlayed(one)) absence = '';
      else absence = isRefused ? 'refused' : 'away';
    },
    /** It has no draft of its own yet: it goes on in this one. */
    keepIn(key) {
      draft ??= key;
    },
    /** Goes on under another id with `next`, and all that can be undone goes along: undo never leads out of it, not
     * to the template either that it was made from. */
    goOnAs(nextId, next = recipe) {
      if (draft) dropDraft(draft);
      const { name, mood } = next;
      const before = now();
      const named = ({ layers }) => checkRecipe({ layers, id: nextId, name, ...(mood && { mood }) }).recipe;
      id = nextId;
      draft = id === NEW ? newDraft() : null;
      recipe = named(next);
      fresh = '';
      history.goOnAs(state => ({ id, draft, recipe: named(state.recipe), fresh }), {
        now: before,
        isByChance: state => state.fresh === 'chance',
      });
      if (draft) keepDraft(draft, recipe);
    },
    /** What happens until `act()` is done is no news either. */
    async quietlyWait(act) {
      isBusy = true;
      try {
        return await act();
      } finally {
        isBusy = false;
      }
    },
    /** Nothing is worked on any more. */
    drop() {
      recipe = id = draft = null;
    },
    /** What another lab can go on with. A surprise that somebody kept to the end is kept, too; those before it are not. */
    leave() {
      if (fresh === 'chance' && !draft && keepDraft((draft = newDraft()), recipe)) fresh = '';
      return { ...now(), history: history.states() };
    },
    /** Plays one that is there already, with the changes last made to it, and works on it. Resolves to whether it
     * does. */
    async take(wanted) {
      return (await quietly(() => page.show.play(wanted, changesTo(wanted) || {}))) !== false;
    },
  };
}
