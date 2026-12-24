/* The buttons on the picture and at the top of the page that only call something,
 * and what the keyboard does. Those that belong to a part are in its file.
 */
import { byId, el } from '../ui/dom.js';
import { LANGUAGES } from '../ui/i18n.js';

function openLanguages(speak) {
  const box = byId('languages');
  for (const [id, name] of Object.entries(LANGUAGES)) {
    box.append(
      el('button', { type: 'button', className: 'bare', lang: id, textContent: id.toUpperCase(), title: name }),
    );
  }
  box.onclick = event => {
    const button = event.target.closest('button');
    if (button) speak(button.lang);
  };
}

/** `does` is what they do with the whole page: speak(language), showTree(changes), together(on), redraw(). */
export function openButtons({ view, navigation, sheet, sharing, fullScreen, editing, filming, does }) {
  openLanguages(does.speak);
  byId('pause').onclick = () => {
    filming.abort();
    view.pause(!view.paused);
    does.redraw();
  };
  byId('tune').onclick = editing.tuneCurrent;
  byId('edit').onclick = editing.editCurrent;
  byId('shape').onclick = () => sheet.toggle('tree');
  byId('together').onclick = () => does.together(true);
  byId('only').onclick = () => does.together(false);
  byId('mine').onclick = () => does.showTree({ tree: null });
  byId('offerYes').onclick = () => navigation.go('settings', { open: 'setup' });
  byId('toolBack').onclick = navigation.up;
  // Not as a link: the part of the address after the # belongs to the show.
  byId('skip').onclick = event => {
    event.preventDefault();
    const side = byId('side');
    side.tabIndex = -1; // only for now, or every click beside the cards would give it the focus
    side.addEventListener('blur', () => side.removeAttribute('tabindex'), { once: true });
    side.focus({ preventScroll: true });
  };
  const useKeys = areUsed => document.body.classList.toggle('by-keys', areUsed);
  document.addEventListener('keydown', () => useKeys(true), { capture: true });
  document.addEventListener('pointerdown', () => useKeys(false), { capture: true });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (sharing.isOpen()) sharing.close();
    else if (sheet.shown) navigation.sheet(null);
    else if (fullScreen.isOn()) fullScreen.end();
    else navigation.up();
  });
}
