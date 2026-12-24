/* What stands beside the text: one of six pages, each drawn by a file in tabs/. */
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { rebuild } from '../../ui/rebuild.js';

export const TABS = ['lessons', 'examples', 'helpers', 'settings', 'check', 'files'];

export function openTabs(first) {
  let open = first;
  let pages = null;
  const panel = el('div', { className: 'code-panel' });
  const buttons = TABS.map(name =>
    el('button', { type: 'button', value: name, textContent: t(`code.tabs.${name}`), onclick: () => show(name) }),
  );
  const row = el('div', { className: 'code-tabs' }, ...buttons);
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', t('code.tabs_label'));

  function draw() {
    if (!pages) return;
    for (const button of buttons) button.setAttribute('aria-pressed', button.value === open);
    rebuild(panel, () => pages[open].draw());
  }
  function show(name) {
    open = name;
    draw();
  }
  return {
    element: el('div', { className: 'code-side' }, row, panel),
    get open() {
      return open;
    },
    /** Gets the pages, by name: { draw() } returns the elements. */
    fill(all) {
      pages = all;
    },
    show,
    draw,
    /** Something has changed that only these pages show. */
    redraw(...names) {
      if (names.includes(open)) draw();
    },
  };
}
