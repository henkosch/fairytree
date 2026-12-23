/* What the parts of the panel are made of. */
import { button as plain, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';

export const button = (key, onclick, className) => plain(t(key), onclick, className);
export const row = (...children) => el('div', { className: 'row' }, ...children);
export const warning = text => el('p', { className: 'scan-warning' }, text);
/** A part of the panel with its title: { element, body }. */
export function part(key) {
  const body = el('div');
  return { element: el('section', {}, el('h3', {}, t(key)), body), body };
}
export const percent = share => Math.round(100 * share).toLocaleString(document.documentElement.lang) + '%';
