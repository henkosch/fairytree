/* The current show: what plays on this screen, and with it on the real tree
 * unless somebody wants it only here. It is chosen, tuned and saved here, and
 * the screen follows the real tree when something else is chosen elsewhere.
 *
 * A show is { id, effect, base, params, name }: `base` is what a profile makes of
 * the effect's settings, `params` only what was tuned on top of that.
 *
 * It says what happens, and the others listen (surroundings.js):
 *
 *   news(what, { show, before, why })
 *   'chosen'      somebody chooses something here, or changes it; it may not play yet
 *   'plays'       something else plays, or the same with settings from elsewhere.
 *                 `why` is 'followed' when the real tree went before, and 'flashing'
 *                 when a change was taken back
 *   'tuned'       somebody has changed its settings here
 *   'saved'       it goes on under another name
 *   'restricted'  nothing may flash from now on
 */
import { strings } from '../../effects/draw.js';
import { asShow } from '../../shared/book.js';
import { FIRST, find, isMeasuring } from '../../shared/catalogue.js';
import { flashes } from '../../shared/flashing.js';
import { NEW } from '../../shared/recipes.js';
import { same, settings, tidy } from '../../shared/settings.js';
import { changesTo, keepChanges } from '../drafts.js';
import { titleOf } from '../names.js';
import { memory } from '../storage.js';

const MEASURED_S = 15; // how much of a show is looked at to say whether it flashes
const DRIFT_S = 0.35; // the screen may be so far from the real tree before it is put right

const DARK = { id: null, defaults: {}, colors: (t, p) => strings()[p.string - 1].map(() => [0, 0, 0]) };
/** The lights are off. */
export const OFF = { id: null, effect: DARK, base: {}, params: {} };

/** Which show it is, with these changes, or null if there is none. */
function showOf(id, params) {
  if (id === null) return OFF;
  const show = find(id);
  if (!show) return null;
  const { effect } = show;
  const usual = { ...effect.defaults, ...show.params };
  const name = show.titles ? undefined : show.name;
  return { id, effect, base: show.params, name, params: tidy(params, effect.defaults, usual) };
}
/** What it is called: a recipe that is not saved yet has its name in itself. */
export const nameOf = show => show.name || (show.id === NEW && show.params.recipe?.name) || titleOf(show.id);

/** Resolves to whether a show would flash. What nobody has measured yet is measured; `isOwnTree`: it is
 * shown on the tree that the page is about, and that one ours are measured on. */
async function wouldFlash(show, isOwnTree) {
  if (show.id === null || isMeasuring(show.id)) return false;
  const { flashes: isMarked, measured = true } = find(show.id) || {};
  const isTuned = Object.keys(show.params).length > 0;
  if (measured && isMarked) return true;
  if (measured && !isTuned && isOwnTree) return false;
  // One that does not work with these settings is for the server to refuse, with the right word.
  return flashes(show.effect, settings(show), MEASURED_S).catch(() => false);
}

/** `say(key)` tells what went wrong. `borrowing()` knows who has the screen. `isStill()`: the
 * picture stands still or is filmed, so it does not follow the real tree. */
export function openCurrentShow({ view, realTree, picture, news, say, borrowing, isStill }) {
  let here = OFF;
  let lastGood = OFF; // the last one that went on the screen
  let choice = 0; // counts what is chosen here: a newer one wins over one that is still being measured
  let onlyHere = memory.get('onlyHere'); // whether the real tree is left alone
  let measuring = false;
  let newer = false; // whether what was tuned is being measured, and tuned further meanwhile

  /** Whether the screen and the real tree show the same. */
  const isInStep = () => !realTree.plays() || (!onlyHere && picture.isOwn());
  const mayPlay = async show => !realTree.mustNotFlash() || !(await wouldFlash(show, picture.isOwn()));
  const refuse = () => say('ui.no_flashing');

  /** Puts a show on the screen, or keeps it for when the guest has gone. `options` are those of view.play. */
  function draw(options, show = here) {
    lastGood = show;
    if (!borrowing().guest) view.play(show.effect, { ...show.base, ...show.params }, options);
  }
  function put(id, params, options, why) {
    const show = showOf(id, params);
    const before = here;
    if (!show) return;
    here = show;
    draw(options);
    news.tell('plays', { show, before, why });
  }

  async function tellTree(how) {
    const { id, params } = here;
    try {
      // On the way to another tree it is for that one, and its picture is on the way, too.
      const { going } = realTree;
      const to = going ? await realTree.there() : realTree.connection;
      const isAside = onlyHere || (!going && !picture.isOwn());
      if (isAside && to.can.tree) return;
      await to.show(id, params, how);
      say('');
    } catch (e) {
      if (e.reason === 'flashing') refuse();
      else say(e.reason === 'broken settings' ? 'ui.broken_settings' : 'ui.tree_refused');
    }
  }
  /** Something is chosen here: it goes on the screen, unless it must not. Resolves to whether it did.
   * `then` does what is left to do; usually that is to tell the real tree. */
  async function attempt(id, params, options, then = tellTree) {
    const show = showOf(id, params);
    const mine = ++choice;
    if (!show) return false;
    if (realTree.mustNotFlash() && !(await mayPlay(show))) {
      if (mine === choice) refuse();
      return false;
    }
    if (mine !== choice) return false;
    borrowing().leave();
    put(id, params, options);
    say('');
    then();
    return true;
  }
  /** What was tuned goes on the screen. When nothing may flash, the picture stays
   * as it was until the new one is measured, and goes back if it flashes. */
  async function showTuned() {
    if (!realTree.mustNotFlash()) {
      draw();
      return tellTree();
    }
    newer = true;
    if (measuring) return;
    measuring = true;
    while (newer) {
      newer = false;
      const show = here;
      const may = await mayPlay(show);
      if (here.id !== show.id) break; // something else was chosen meanwhile
      if (may) draw({}, show);
      if (newer) continue;
      if (may) tellTree();
      else takeBack();
    }
    measuring = false;
  }
  function takeBack() {
    refuse();
    keepChanges(lastGood.id, lastGood.params);
    put(lastGood.id, lastGood.params, {}, 'flashing');
  }

  /** The catalogue has changed, perhaps from another phone, and what plays with it. */
  function keepUp() {
    if (here.id === null) return;
    const show = find(here.id);
    // The profile that plays was removed: its effect goes on, with the same settings.
    if (!show) {
      const { id } = here.effect;
      if (find(id)) put(id, asShow(settings(here), find(id)), {});
      return;
    }
    // Somebody changed the program of the effect that plays: it goes on as the new one.
    if (show.effect !== here.effect) put(here.id, here.params, { at: view.seconds() });
    else if (!same(show.params, here.base)) put(here.id, here.params, {});
  }
  /** Something else is on the real tree, or the same at another moment. */
  function catchUp({ id, params, seconds, fade_s: blend }) {
    const show = showOf(id, params);
    if (!show) return;
    if (id !== here.id || !same(show.params, here.params)) {
      put(id, params, { at: seconds, blend: id === here.id ? undefined : blend }, 'followed');
      if (!picture.isOwn() && realTree.mustNotFlash()) stopFlashing();
    } else if (realTree.plays() && Math.abs(view.seconds() - seconds) > DRIFT_S) draw({ at: seconds });
  }
  /** Nothing may flash from now on: what is only on this screen has to be looked at, too. */
  async function stopFlashing() {
    news.tell('restricted');
    const show = here;
    if (show.id === null || (realTree.plays() && isInStep()) || (await mayPlay(show)) || here !== show) return;
    put(FIRST, {}, { at: 0 });
    if (!realTree.plays()) await tellTree();
    refuse();
  }

  return {
    get now() {
      return here;
    },
    isInStep,
    stopFlashing,
    /** Resolves to whether it plays now. */
    play(id, params) {
      news.tell('chosen');
      return attempt(id, params, {});
    },
    /** The same for a step back or forward: null if something else was chosen meanwhile. A group that
     * takes turns goes on after it. */
    async goBackTo(id, params) {
      news.tell('chosen');
      const mine = choice + 1;
      const done = await attempt(id, params, { at: 0 }, () => tellTree({ goOn: true }));
      return done || mine === choice ? done : null;
    },
    /** A show with the changes this browser last made to it. */
    choose(id) {
      news.tell('chosen');
      return attempt(id, changesTo(id), { at: here.id === id ? undefined : 0 });
    },
    /** What a link carries plays on this screen only: opening it must not change a real tree. */
    playLinked(id, params, { name, blend }) {
      return attempt(id, params, { at: 0, blend }, () => {
        onlyHere = true;
        if (name && !find(id).name) here = { ...here, name };
        if (!realTree.plays()) tellTree();
      });
    },
    /** Something is chosen that is no show, or on another tree: what is still being measured is not wanted
     * any more. Returns a function that says whether this is still the latest. */
    choosing() {
      const mine = ++choice;
      return () => mine === choice;
    },
    /** New settings for what plays, from the tuning panel or the lab. */
    change(params) {
      news.tell('chosen');
      choice++;
      here = { ...here, params };
      keepChanges(here.id, params);
      news.tell('tuned', { show: here, before: here });
      showTuned();
    },
    /** What plays goes on under another name: it was just saved as that profile. */
    become(id) {
      const show = showOf(id, {});
      const before = here;
      if (!show) return;
      keepChanges(here.id, {});
      keepChanges(id, {});
      here = show;
      draw({ at: view.seconds() });
      news.tell('saved', { show, before });
    },
    /** The guest has gone: what the real tree shows goes on where that is, anything else from its beginning. */
    goOn() {
      const { state } = realTree;
      draw({ at: realTree.plays() && isInStep() && state ? state.show.seconds : 0 });
    },
    /** What a program that played by itself had covered. */
    uncover: () => draw(),
    /** Whether the real tree is to show what is chosen here; also on the next visit. */
    together(on) {
      onlyHere = !on;
      memory.set({ onlyHere });
    },
    tellTree,
    /** The connection's news. The screen follows the real tree, except while it stands still or is filmed.
     * A visit always starts with something to see, also when only here, or when the lights are off. */
    follow(state, before) {
      keepUp();
      const isDark = state.show.id === null;
      if (!before && here.id === null && isDark) return put(FIRST, {}, { at: 0 });
      const isAlone = !isInStep() && here.id !== null;
      const stayedDark = isDark && (before?.show.id ?? null) === null;
      if (!isAlone && !stayedDark && !isStill() && !measuring) catchUp(state.show);
    },
  };
}
