/* The page of the functions: a tap puts one into the code. */
import { el } from '../../../ui/dom.js';
import { has, t } from '../../../ui/i18n.js';
import { helperCard } from '../cards.js';
import { HELPERS } from '../lists.js';

/** `insert(name)` puts a helper where the cursor is. */
export function helpersPage({ insert }) {
  function helperButton(name) {
    return el(
      'button',
      { type: 'button', className: 'item', onclick: () => insert(name) },
      helperCard(name, { t, has, example: false }),
    );
  }
  const group = ([name, helpers]) => [
    el('h3', {}, t(`code.groups.${name}`)),
    el('div', { className: 'code-list' }, ...Object.keys(helpers).map(helperButton)),
  ];
  return {
    draw: () => [el('p', { className: 'note' }, t('code.helpers_note')), ...Object.entries(HELPERS).flatMap(group)],
  };
}
