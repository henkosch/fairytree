/* A password for the page: whoever opens it at home has to know it then. */
import { SHORTEST } from '../../../shared/password.js';
import { PROJECT } from '../../ui/addresses.js';
import { button, careful, el } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { rebuild } from '../../ui/rebuild.js';

export const title = 'password.title';

/** What is wrong with the two that were typed, as the key of a text, or null. */
export function mistakeIn(password, again) {
  if (password.length < SHORTEST) return 'password.short';
  return password === again ? null : 'password.different';
}

export function open(box, { connection, page, t }) {
  const said = el('p', { role: 'status' });
  const state = el('b');
  const buttons = el('div', { className: 'row' });
  const paragraph = key => el('p', { className: 'note' }, t(key, { n: SHORTEST }));

  function field(name) {
    // A new one: the browser may think one up and keep it, but does not fill in that of something else.
    const input = el('input', { type: 'password', autocomplete: 'new-password', required: true });
    return { input, row: el('label', { className: 'field' }, el('span', {}, t(name)), input) };
  }
  const first = field('password.new');
  const second = field('password.again');

  function say(key, isWrong = false) {
    said.className = isWrong ? 'line' : 'line good';
    said.textContent = t(key, { n: SHORTEST });
  }
  /** Sets it, or takes it away with null. */
  async function change(password) {
    said.textContent = '';
    try {
      await connection.setPassword(password);
      form.reset();
      say(password === null ? 'password.removed' : 'password.saved');
    } catch (e) {
      say('ui.not_saved', true);
    }
  }
  function submit(event) {
    event.preventDefault();
    const mistake = mistakeIn(first.input.value, second.input.value);
    if (!mistake) return change(first.input.value);
    say(mistake, true);
    (mistake === 'password.short' ? first : second).input.focus();
  }
  const form = el(
    'form',
    // What is wrong is said here in the language of the page, not by the browser in its own.
    { className: 'entry', noValidate: true, onsubmit: submit },
    first.row,
    second.row,
    paragraph('password.note'),
    buttons,
    said,
  );

  /** What to do about a forgotten one. The way out is a command, so it is in the guide and not here. */
  function forgotten() {
    if (withHomeAssistant) return paragraph('password.forgotten_home_assistant');
    const href = `${PROJECT}/blob/main/docs/security${current() === 'hu' ? '.hu.md#jelsz%C3%B3val' : '.md#with-a-password'}`;
    const text = paragraph('password.forgotten');
    text.append(' ', el('a', { href, target: '_blank', rel: 'noopener' }, t('password.forgotten_how')));
    return text;
  }
  const withHomeAssistant = !!page.state()?.home_assistant;
  let isSet = null;
  function draw() {
    if (isSet === !!page.state()?.password) return;
    isSet = !!page.state()?.password;
    state.textContent = t(isSet ? 'password.on' : 'password.off');
    rebuild(buttons, () => {
      const save = button(t(isSet ? 'password.change' : 'password.set'), null, 'plain main');
      save.type = 'submit';
      return [save, isSet ? careful(t('password.remove'), t('password.sure'), () => change(null)) : null];
    });
  }
  draw();
  box.append(
    el('p', { className: 'lead' }, t('password.what')),
    ...(withHomeAssistant ? [paragraph('password.home_assistant')] : []),
    state,
    form,
    forgotten(),
  );
  return page.listen(draw);
}
