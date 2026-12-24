/* Everything of one's own, however it was made, and what can be done with it.
 *
 *   layers    a recipe from the effect lab, saved, or a draft with a `key`
 *   code      a program from the effect editor, kept in this browser under its `key`
 *   file      a program in data/effects/ on the server: it is changed there
 *   colours   an effect in other colours: a profile
 *
 * An entry is { kind, id, key, name, unsaved }: `id` is the show, `key` that of a
 * draft or a program, `unsaved` as in ownWork() (drafts.js).
 */
import { find, shows } from '../../effects/engine/catalogue/catalogue.js';
import { changesTo, dropDraft, forget, keepChanges, keepDraft, lastFirst, newDraft, ownWork, touch } from './drafts.js';
import { freeName, titleOf } from '../ui/names.js';
import { dropWork, isHomeless, keepWork, newKey, ownWorks } from './works.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';

function kindOf(show) {
  if (show.titles) return 'file';
  return show.effect.defaults.recipe ? 'layers' : 'colours';
}
/** The entry of a show, or null if it is one of ours. */
export function entryOf(id) {
  const show = find(id);
  if (!show?.name || id === NEW) return null;
  const kind = kindOf(show);
  if (kind === 'layers') return ownEffects().find(one => one.id === id);
  return { kind, id, key: null, name: titleOf(id), unsaved: changesTo(id) && kind === 'colours' ? 'changed' : '' };
}
/** All of them, the one worked on last before the others. */
export const ownEffects = () =>
  lastFirst([
    ...ownWork().map(one => ({ kind: 'layers', ...one })),
    ...ownWorks().map(work => {
      const { key, name } = work;
      return { kind: 'code', id: null, key, name, unsaved: isHomeless(key) ? 'changed' : '', work };
    }),
    ...shows()
      .filter(show => show.name && kindOf(show) !== 'layers')
      .map(show => entryOf(show.id)),
  ]);

const noRoom = () => new Error('no room');

/** A program under another name, which stands in it, too. `retitled` as in openOwnEffects. */
async function copyProgram({ work }, name, retitled) {
  const key = newKey();
  const text = await retitled(work.text, name);
  if (!keepWork({ key, name, text, trusted: work.trusted })) {
    dropWork(key);
    throw noRoom();
  }
  touch(key);
}
async function copyColours({ id }, name, connection) {
  const { effect, params } = find(id);
  touch(await connection.saveProfile({ name, effect: effect.id, params: { ...params, ...changesTo(id) } }));
}
/** A draft becomes another draft, and what is saved is saved once more. */
async function copyLayers({ key, recipe }, name, connection) {
  const { id: old, ...rest } = recipe;
  if (!key) {
    touch(await connection.saveRecipe({ ...rest, name }));
    return;
  }
  const made = newDraft();
  if (keepDraft(made, { ...rest, id: NEW, name })) return;
  dropDraft(made);
  throw noRoom();
}

/** What changes them. `connection` is a function: another tree may be looked at. `retitled(text, title)` resolves
 * to the text of a program under that title. The panels get it as `page.own`. */
export function openOwnEffects({ connection, state, current, play, retitled, t }) {
  let news = null; // said in the list when it is opened next: { text, undo }

  /** Removes what the server keeps. Resolves to a function that brings it back. */
  async function removeSaved({ kind, id }) {
    const { effect, params, name } = find(id);
    const changes = changesTo(id);
    const { groups = [], timetable } = state() ?? {};
    const itsGroups = groups.filter(group => group.shows.includes(id));
    const itsSlots = timetable?.slots.filter(slot => slot.play?.show === id) ?? [];
    keepChanges(id, {}); // or they would be kept as an effect of their own
    try {
      await connection().remove(id);
      forget(id);
    } catch (e) {
      keepChanges(id, changes ?? {});
      throw e;
    }
    function saveAgain() {
      const { id: old, ...recipe } = params.recipe ?? {};
      return kind === 'layers'
        ? connection().saveRecipe(recipe)
        : connection().saveProfile({ name, effect: effect.id, params });
    }
    return async () => {
      const back = await saveAgain();
      touch(back);
      if (changes) keepChanges(back, changes.recipe ? { recipe: { ...changes.recipe, id: back } } : changes);
      // It has another id now, and goes where it was.
      for (const { id: group } of itsGroups) await connection().favourite(back, true, group);
      for (const slot of itsSlots) await connection().timetable({ slot: { ...slot, play: { show: back } } });
    };
  }
  return {
    /** What there is to say, once. */
    takeNews() {
      const now = news;
      news = null;
      return now;
    },
    tell(what) {
      news = what;
    },
    /** Another one like it, of the same kind. Resolves to its name; an error if it could not be kept. */
    async copy(entry) {
      const { kind, id } = entry;
      const taken = ownEffects().map(one => one.name);
      const name = freeName(entry.name || t('code.unnamed'), taken);
      const played = current();
      if (kind === 'code') await copyProgram(entry, name, retitled);
      else if (kind === 'colours') await copyColours(entry, name, connection());
      else await copyLayers(entry, name, connection());
      // Whoever keeps what is playing as a new one makes that the one that plays. This is only a copy.
      if (id && played.id === id && current().id !== id) await play(id, played.params);
      return name;
    },
    /** Resolves to a function that brings it back; an error if it is still there. */
    async remove(entry) {
      const { kind, key, recipe, work } = entry;
      if (kind === 'code') {
        dropWork(key);
        forget(key);
        return async () => {
          const { seen, ...again } = work;
          keepWork(again);
          touch(key);
        };
      }
      if (key) {
        dropDraft(key);
        return async () => keepDraft(key, { ...recipe, id: NEW });
      }
      return removeSaved(entry);
    },
  };
}
