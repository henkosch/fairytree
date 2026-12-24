/* The bar with the places, always in sight: the lit one owns what is beside the
 * tree. A dot says that something was left open in another one.
 */
import { byId, el, icon } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { scroller } from '../ui/layout.js';
import { places } from '../panels/index.js';
import { toolOf } from './navigation.js';

const NAMES = {
  effects: 'ui.effects',
  mine: 'ui.place_mine',
  plan: 'ui.place_plan',
  settings: 'ui.place_settings',
};

export function openNavigationBar({ navigation, realTree, sheet, fullScreen }) {
  const bar = byId('places');
  /** To a place as it was left; the lit one goes to its root, and then to the top. */
  function goTo(id) {
    fullScreen.end();
    const { now } = navigation;
    if (id === now.place && now.open) return navigation.up();
    if (id === now.place) return scroller().scrollTo({ top: 0, behavior: 'smooth' });
    // The colours stay behind: what plays may be another one there.
    navigation.goBackTo(id, { sheet: !sheet.covers() && now.sheet === 'tree' ? 'tree' : null });
  }
  /** To the cards, whatever else was left open there. */
  function toCards() {
    const { now } = navigation;
    if (now.place === 'effects' && !now.open) return goTo('effects');
    fullScreen.end();
    navigation.go('effects', { open: null });
  }
  function button({ id, icon: picture }) {
    const name = el('span', {}, t(NAMES[id]));
    const left = el('span', { className: 'unseen' });
    return el('button', { type: 'button', value: id, onclick: () => goTo(id) }, icon(picture), name, left);
  }
  function mark(one) {
    const { now } = navigation;
    const isLit = one.value === now.place;
    const isLeftOpen = !isLit && !!toolOf(navigation.openIn(one.value));
    if (isLit) one.setAttribute('aria-current', now.open ? 'true' : 'page');
    else one.removeAttribute('aria-current');
    one.classList.toggle('left', isLeftOpen);
    one.lastElementChild.textContent = isLeftOpen ? t('ui.left_open') : '';
  }
  return {
    toCards,
    draw() {
      const all = places(realTree.connection.can);
      const names = all.map(({ id }) => t(NAMES[id])).join();
      if (bar.dataset.names !== names) {
        bar.dataset.names = names;
        bar.replaceChildren(...all.map(button));
      }
      for (const one of bar.children) mark(one);
    },
  };
}
