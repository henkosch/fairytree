/* What the editor says: the line under the buttons with what is wrong and what
 * can be done about it, and the notes over the text.
 */
import { button, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';

/** `does` is what the buttons do: showLine(), importIt(), start() and save(). */
export function openSaid(does) {
  const note = el('p', { className: 'code-note' });
  note.setAttribute('role', 'status');
  const toLine = button('', does.showLine);
  const importIt = button('', does.importIt);
  const restart = button(t('code.restart'), does.start);
  const line = el('div', { className: 'code-said', tabIndex: -1 }, note, toLine, importIt, restart);
  const news = el('div', { className: 'away', hidden: true });
  const stranger = el('div', { className: 'away', hidden: true });
  stranger.append(el('p', {}, t('code.stranger')), button(t('code.run'), does.start, 'plain main'));
  let informed = null; // the key of what stands in `news`

  return {
    line,
    news,
    stranger,
    say(text) {
      note.textContent = text;
    },
    /** The same by the key of a text. */
    tell(key) {
      note.textContent = t(key);
    },
    /** Something that has to be read: it stays until another work is opened. */
    inform(key, values) {
      informed = key;
      news.hidden = !key;
      const save = key === 'code.not_kept' ? button(t('code.save_file'), does.save) : null;
      news.replaceChildren(...(key ? [el('p', {}, t(key, values)), save].filter(Boolean) : []));
    },
    get informed() {
      return informed;
    },
    /** `trouble` as in problems.js, or null. */
    draw({ trouble, hasBadEnd, isStranger }) {
      toLine.hidden = !trouble?.line;
      if (trouble?.line) toLine.textContent = t('code.to_line', { line: trouble.line });
      importIt.hidden = !trouble?.fix;
      if (trouble?.fix) importIt.textContent = t('code.import_it', { name: trouble.fix });
      restart.hidden = !hasBadEnd;
      line.classList.toggle('wrong', !!trouble);
      stranger.hidden = !isStranger;
    },
    focus: () => line.focus({ preventScroll: true }),
  };
}
