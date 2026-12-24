/* A row of the list of one's own effects. */
import { button, el, iconButton } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed, removing } from '../../ui/rebuild.js';

/** What stands under the name, with dots between. */
function facts({ playing, note, unsaved }) {
  const parts = [playing ? t('ui.playing') : null, note, unsaved ? el('b', {}, unsaved) : null].filter(Boolean);
  return el('small', {}, ...parts.flatMap((part, k) => (k ? [' · ', part] : [part])));
}
/** Whether it is really to be deleted. `close()` gives the focus back. */
function question(id, remove, close) {
  const no = button(t('lab.cancel'), close);
  const box = el('div', { className: 'question', hidden: true }, el('span', {}, t('lab.sure')));
  box.append(removing(`delete-${id}`, button(t('lab.delete'), remove, 'plain main')), no);
  return { box, no };
}

/** One row: `picture` is an element, `note` a line under the name, `unsaved` what stands
 * after it if this is not saved, `playing` whether it plays now, `show` its id if it is one. A tap on it calls
 * `open`. `copy` and `remove` may be null. */
export function ownRow({ id, show, name, picture, note, unsaved, playing, open, edit, copy, remove }) {
  const words = el('span', {}, el('b', {}, name), facts({ playing, note, unsaved }));
  const main = keyed(`own-${id}`, el('button', { type: 'button', className: 'open', onclick: open }, picture, words));
  if (playing) main.setAttribute('aria-current', 'true');
  const pen = keyed(`pen-${id}`, iconButton('pen', t('ui.edit_it', { name }), edit));
  const twin = copy ? keyed(`copy-${id}`, iconButton('copy', t('lab.copy_it', { name }), copy)) : null;
  const head = el('div', { className: 'head' }, main, pen, twin);
  const row = el('li', { className: 'ownrow' + (playing ? ' now' : '') }, head);
  if (show) row.dataset.show = show;
  if (!remove) return row;

  const bin = keyed(`bin-${id}`, iconButton('bin', t('lab.delete_it', { name }), toggle));
  const { box, no } = question(id, remove, () => {
    box.hidden = true;
    bin.focus({ preventScroll: true });
  });
  function toggle() {
    box.hidden = !box.hidden;
    if (box.hidden) return;
    no.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }
  head.append(bin);
  row.append(box);
  return row;
}
