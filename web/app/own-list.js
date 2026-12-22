/* A row of the list of one's own effects, and names that are not taken yet. */
import { button, el, iconButton } from './dom.js';

/** `name`, or if it is taken the same with a number: "Snowfall 2". Our titles may say where a long word can be parted. */
export function freeName(title, taken) {
  const name = title.replaceAll('\u00ad', ''); taken = taken.map(one => String(one).replaceAll('\u00ad', ''));
  const base = name.replace(/ \d+$/, '');
  let one = name;
  for (let n = 2; taken.includes(one); n++) one = `${base} ${n}`;
  return one;
}

/** One row: `picture` is an element, `note` a line under the name, `unsaved` what stands
 * after it if this is not saved, `playing` whether it plays now. A tap on it calls
 * `open`. `copy` and `remove` may be null. */
export function ownRow({ id, show, name, picture, note, unsaved, playing, open, edit, copy, remove }, t) {
  const parts = [playing ? t('ui.playing') : null, note, unsaved ? el('b', {}, unsaved) : null].filter(Boolean);
  const main = el('button', { type: 'button', className: 'open', onclick: open }, picture, el('span', {}, el('b', {}, name), el('small', {}, ...parts.flatMap((part, k) => (k ? [' · ', part] : [part])))));
  main.dataset.focus = `own-${id}`;
  if (playing) main.setAttribute('aria-current', 'true');
  const tools = [iconButton('pen', t('ui.edit_it', { name }), edit), ...(copy ? [iconButton('copy', t('lab.copy_it', { name }), copy)] : [])];
  const row = el('li', { className: 'ownrow' + (playing ? ' now' : '') }, el('div', { className: 'head' }, main, ...tools));
  if (show) row.dataset.show = show;
  if (!remove) return row;
  const bin = iconButton('bin', t('lab.delete_it', { name }), () => { question.hidden = !question.hidden; if (!question.hidden) { no.focus({ preventScroll: true }); question.scrollIntoView({ block: 'nearest' }); } });
  const no = button(t('lab.cancel'), () => { question.hidden = true; bin.focus({ preventScroll: true }); });
  const question = el('div', { className: 'question', hidden: true }, el('span', {}, t('lab.sure')), button(t('lab.delete'), remove, 'plain main'), no);
  row.firstElementChild.append(bin); row.append(question);
  return row;
}
