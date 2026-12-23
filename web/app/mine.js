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
import { find, shows } from '../shared/catalogue.js';
import { changesTo, dropDraft, forget, keepChanges, keepDraft, lastFirst, newDraft, ownWork, touch } from './drafts.js';
import { freeName, titleOf } from './names.js';
import { dropWork, isHomeless, keepWork, newKey, ownWorks } from './panels/code/works.js';
import { NEW } from '../shared/recipes.js';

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

/** What changes them. `connection` is a function: another tree may be looked at. The panels get it as
 * `page.own`. */
export function openMine({ connection, state, current, play, t }) {
  let news = null; // said in the list when it is opened next: { text, undo }
  const nameless = () => t('code.unnamed');
  const free = name =>
    freeName(
      name,
      ownEffects().map(one => one.name),
    );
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
    async copy({ kind, id, key, name, recipe, work }) {
      const next = free(name || nameless());
      const played = current();
      if (kind === 'code') {
        // The title stands in the program, too.
        const { titled } = await import('./panels/code/source.js');
        const made = newKey();
        const text = titled(work.text, next, document.documentElement.lang);
        if (!keepWork({ key: made, name: next, text, trusted: work.trusted })) {
          dropWork(made);
          throw new Error('no room');
        }
        touch(made);
      } else if (kind === 'colours') {
        const { effect, params } = find(id);
        touch(
          await connection().saveProfile({ name: next, effect: effect.id, params: { ...params, ...changesTo(id) } }),
        );
      } else {
        const { id: old, ...rest } = recipe;
        const made = newDraft();
        if (key) {
          if (!keepDraft(made, { ...rest, id: NEW, name: next })) {
            dropDraft(made);
            throw new Error('no room');
          }
        } else touch(await connection().saveRecipe({ ...rest, name: next }));
      }
      // Whoever keeps what is playing as a new one makes that the one that plays. This is only a copy.
      if (id && played.id === id && current().id !== id) await play(id, played.params);
      return next;
    },
    /** Resolves to a function that brings it back; an error if it is still there. */
    async remove({ kind, id, key, recipe, work }) {
      if (kind === 'code') {
        dropWork(key);
        forget(key);
        return async () => {
          keepWork({ ...work, seen: undefined });
          touch(key);
        };
      }
      if (key) {
        dropDraft(key);
        return async () => keepDraft(key, { ...recipe, id: NEW });
      }
      const { effect, params, name } = find(id);
      const changes = changesTo(id);
      const { groups = [], timetable } = state() ?? {};
      const places = groups.filter(g => g.shows.includes(id));
      const slots = timetable?.slots.filter(slot => slot.play?.show === id) ?? [];
      keepChanges(id, {}); // or they would be kept as an effect of their own
      try {
        await connection().remove(id);
        forget(id);
      } catch (e) {
        keepChanges(id, changes ?? {});
        throw e;
      }
      return async () => {
        const { id: old, ...rest } = params.recipe ?? {};
        const back =
          kind === 'layers'
            ? await connection().saveRecipe(rest)
            : await connection().saveProfile({ name, effect: effect.id, params });
        touch(back);
        if (changes) keepChanges(back, changes.recipe ? { recipe: { ...changes.recipe, id: back } } : changes);
        // It has another id now, and goes where it was.
        for (const g of places) await connection().favourite(back, true, g.id);
        for (const slot of slots) await connection().timetable({ slot: { ...slot, play: { show: back } } });
      };
    },
  };
}
