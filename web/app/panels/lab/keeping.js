/* Keeping what the lab works on: saving it, under this name or another, and
 * removing it.
 */
import { find } from '../../../shared/catalogue.js';
import { button, careful, el } from '../../ui/dom.js';
import { dropDraft, keepChanges, touch } from '../../own/drafts.js';
import { t } from '../../ui/i18n.js';
import { exportRecipe } from './files.js';
import { openNaming } from './naming.js';
import { freeRecipeName, recipeOf } from './work.js';

/** `panel` is the lab: { say(text), draw(key), isOpen() }. `asked` is what was in the form when it was closed. */
export function openKeeping({ connection, page, work, panel }, asked) {
  let isSaving = false;
  const naming = openNaming({ save: answers => save(withAnswers(answers)), redraw: panel.draw }, asked);

  function withAnswers({ name, mood, id }) {
    const { mood: oldMood, id: oldId, ...rest } = work.now.recipe;
    return { ...rest, name, ...(id && { id }), ...(mood && { mood }) };
  }
  /** Without an `id` it is saved as a new one. */
  function ask({ name = work.now.recipe.name, id = null } = {}) {
    panel.say();
    naming.ask({ name, id, mood: work.now.recipe.mood ?? '' });
  }
  async function save(recipe) {
    if (isSaving) return; // a double tap
    const { id, draft } = work.now;
    const { absence } = work;
    let saved = null;
    isSaving = true;
    try {
      // The show gets its new id on the way: that is no other one.
      saved = await work.quietlyWait(() => connection.saveRecipe(recipe));
    } catch (e) {
      panel.say(t('lab.not_saved'));
    } finally {
      isSaving = false;
    }
    if (saved) {
      touch(saved);
      // Somebody has gone on to another one meanwhile, or left.
      if (!panel.isOpen() || work.now.id !== id || work.now.draft !== draft) dropDraft(draft);
      else goOnAs(saved, absence);
    }
    if (panel.isOpen()) panel.draw();
  }
  /** The work is saved under this id now. `absence` says why something else played when it was sent, if it did. */
  function goOnAs(id, absence) {
    // What was changed is in it now: it must not come back as another effect.
    keepChanges(id, {});
    naming.end();
    work.goOnAs(id, recipeOf({ effect: find(id).effect, base: find(id).params }));
    // What plays goes on under its new name, unless it is something else.
    if (!absence) work.quietly(() => page.show.become(id));
    // One that must not flash is not played for being saved: what is said about it stays true.
    if (absence !== 'refused') work.compare(page.show.now());
    panel.say(t('lab.saved'));
  }
  /** Out of the lab: in the list one can undo it. */
  async function remove() {
    const { id, draft, recipe } = work.now;
    const one = { kind: 'layers', id, key: draft, name: recipe.name, recipe };
    const isPlaying = page.own.isPlaying(one);
    let undo;
    try {
      undo = await work.quietlyWait(() => page.own.remove(one));
    } catch (e) {
      return panel.say(t('lab.not_saved'));
    }
    page.own.tell({ undo, text: t(isPlaying ? 'mine.removed_plays' : 'mine.removed', { name: recipe.name }) });
    work.drop();
    if (panel.isOpen()) page.going.up();
  }
  return {
    get answers() {
      return naming.answers;
    },
    /** The form is not wanted any more. */
    end: naming.end,
    form: naming.draw,
    /** What a tap on "Save" does. */
    save() {
      if (naming.answers) naming.submit();
      else if (work.isSaved()) save({ ...work.now.recipe, id: work.now.id });
      else ask();
    },
    rename: () => ask({ id: work.isSaved() ? work.now.id : null }),
    /** Everything one does rarely. */
    more() {
      const { recipe, draft } = work.now;
      const isSaved = work.isSaved();
      const buttons = [];
      const copy = () => ask({ name: freeRecipeName(recipe.name) });
      function startOver() {
        work.edit(work.original());
        panel.draw();
      }
      if (isSaved) buttons.push(button(t('lab.rename'), this.rename), button(t('lab.save_copy'), copy));
      buttons.push(button(t('lab.export'), () => exportRecipe(work.now.recipe)));
      if (isSaved && work.isChanged()) buttons.push(button(t('lab.start_over'), startOver));
      if (isSaved || draft) buttons.push(careful(t('lab.remove'), t('lab.sure'), remove));
      return el('details', {}, el('summary', {}, t('lab.more')), el('div', { className: 'row' }, ...buttons));
    },
  };
}
