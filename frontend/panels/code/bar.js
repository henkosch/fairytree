/* The bar over the text: the name of the work, and the round buttons. */
import { el, iconButton } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';

/** `does` is what they do: rename(name), start(), undo(), redo() and find(). */
export function openBar(does) {
  const name = el('input', {
    type: 'text',
    maxLength: 60,
    enterKeyHint: 'done',
    title: t('code.name'),
    placeholder: t('code.name'),
    oninput: () => does.rename(name.value),
  });
  name.setAttribute('aria-label', t('code.name'));
  const start = iconButton('first', t('code.from_start'), does.start);
  start.title += ' (Ctrl+Enter)';
  const undo = iconButton('undo', t('lab.undo'), does.undo);
  const redo = iconButton('redo', t('lab.redo'), does.redo);
  const find = iconButton('find', t('code.find'), does.find);
  return {
    element: el('div', { className: 'code-bar' }, name, start, undo, redo, find),
    /** Shows another name, unless somebody is writing it just now or it `must` be. */
    showName(text, must = false) {
      if (must || name !== document.activeElement) name.value = text;
    },
    /** `can` is { undo, redo }; null as long as the editor is not there. */
    draw({ can, isLive }) {
      undo.disabled = !can?.undo;
      redo.disabled = !can?.redo;
      find.disabled = !can;
      start.disabled = !isLive;
    },
  };
}
