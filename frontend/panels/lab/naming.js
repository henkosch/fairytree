/* The form that asks for the name and the mood of an effect before it is saved. */
import { LIMITS, MOODS } from '../../../effects/engine/recipes/recipe.js';
import { button, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/rebuild.js';
import { choices } from './controls.js';

/** `save({ name, mood, id })` keeps it, `redraw(key)` draws the panel anew. `asked` is what was in the form when
 * the lab was closed, or null. */
export function openNaming({ save, redraw }, asked = null) {
  /** What is in the form while it is open: { name, mood, id }. Without an `id` it is saved as a new one. */
  let answers = asked;
  let form = null;

  function moods() {
    const box = el('div');
    function draw() {
      const options = [['', t('lab.any_mood')], ...MOODS.map(mood => [mood, t(`ui.mood_${mood}`)])];
      box.replaceChildren(
        choices(t('lab.mood'), options, answers.mood, mood => {
          answers.mood = mood;
          draw();
        }),
      );
    }
    draw();
    return box;
  }
  function cancel() {
    answers = null;
    redraw('save');
  }
  function submitted(event) {
    event.preventDefault();
    if (answers.name.trim()) save(answers);
  }
  /** Only the form is closed: the lab stays open. */
  function keyDown(event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    cancel();
  }
  return {
    get answers() {
      return answers;
    },
    ask(about) {
      answers = about;
      redraw('name');
      form.scrollIntoView({ block: 'start' });
      form.querySelector('input').select();
    },
    /** Presses its button. */
    submit: () => form.requestSubmit(),
    end() {
      answers = null;
    },
    draw() {
      if (!answers) return null;
      const input = el('input', {
        type: 'text',
        value: answers.name,
        maxLength: LIMITS.name,
        enterKeyHint: 'done',
        required: true,
      });
      input.setAttribute('aria-label', t('lab.name'));
      input.oninput = () => {
        answers.name = input.value;
      };
      const what = key => el('p', { className: 'what' }, t(key));
      form = el(
        'form',
        { className: 'savebox', onsubmit: submitted, onkeydown: keyDown },
        el('label', {}, el('span', { className: 'what' }, t('lab.name')), keyed('name', input)),
        what('lab.mood'),
        moods(),
        el(
          'div',
          { className: 'row' },
          el('button', { className: 'plain main', textContent: t('lab.save') }),
          button(t('lab.cancel'), cancel),
        ),
      );
      return form;
    },
  };
}
