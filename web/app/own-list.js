/* The list of one's own effects, the same in the effect lab and in the effect
 * editor: a tap goes on with one, and each can be copied and deleted.
 */
import { button, el, iconButton } from './dom.js';

/** `name`, or if it is taken the same with a number: "Snowfall 2". Our titles may say where a long word can be parted. */
export function freeName(title, taken) {
  const name = title.replaceAll('\u00ad', ''); taken = taken.map(one => String(one).replaceAll('\u00ad', ''));
  const base = name.replace(/ \d+$/, '');
  let one = name;
  for (let n = 2; taken.includes(one); n++) one = `${base} ${n}`;
  return one;
}

/** One row: `picture` is an element or missing, `note` a line under the name,
 * `unsaved` what stands before it if this is not saved, `playing` whether it plays now. */
export function ownRow({ id, name, picture, note = '', unsaved = '', playing = false, open, copy, remove }, t) {
  const small = el('small', {}, ...[playing ? t('ui.playing') : null, unsaved ? el('b', {}, unsaved) : null, note].filter(Boolean).flatMap((part, k) => (k ? [' · ', part] : [part])));
  const main = el('button', { type: 'button', className: 'open', onclick: open }, ...(picture ? [picture] : []), el('span', {}, el('b', {}, name), ...(small.childNodes.length ? [small] : [])));
  main.dataset.focus = `own-${id}`;
  const bin = iconButton('bin', t('lab.delete_it', { name }), () => { if (question.hidden) { question.hidden = false; no.focus({ preventScroll: true }); question.scrollIntoView({ block: 'nearest' }); } else question.hidden = true; });
  const no = button(t('lab.cancel'), () => { question.hidden = true; bin.focus({ preventScroll: true }); });
  const question = el('div', { className: 'question', hidden: true }, el('span', {}, t('lab.sure')), button(t('lab.delete'), remove, 'plain main'), no);
  return el('li', { className: 'ownrow' + (playing ? ' now' : '') }, el('div', { className: 'head' }, main, iconButton('copy', t('lab.copy_it', { name }), copy), bin), question);
}
