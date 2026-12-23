/* The row of trees to choose from: the real one, one that came with a link, one's
 * own samples, and the ready ones.
 */
import { pictureOf } from '../../../shared/tree-choice.js';
import { el, icon } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { treeName } from '../../ui/names.js';
import { allSamples, card } from './cards.js';

/** `now` is the choice of the tree in the picture (web/shared/tree-choice.js), and `realLayout` the layout of the
 * page's real tree, or null if it has none. `choose(changes)` shows another one, and `makeNew()` makes a sample. */
export function treeRow({ now, realLayout, state, choose, makeNew }) {
  const cardFor = (key, name, treeChoice, pressed, onclick) =>
    card({ key, ...pictureOf(treeChoice), name, pressed, onclick }, t);

  function realOne() {
    const { looks } = pictureOf({ ...now, tree: null }, state.look);
    const name = state.trees ? treeName(state.trees, state.tree) : t('tree.mine');
    const onclick = () => choose({});
    return card({ key: 'mine', layout: realLayout, looks, name, pressed: now.tree === null, onclick }, t);
  }
  /** A ready one, with the fir that was chosen for it if it is the one in the picture. */
  function readyOne({ key, name, treeChoice }) {
    // Without lights of somebody's own the page's tree is the measured one.
    const isUsual = key === 'living' && !realLayout;
    const isOn = now.tree === key || (isUsual && now.tree === null);
    const act = () => choose(isUsual ? {} : { tree: key });
    return cardFor(key, name, isOn ? { ...now, tree: key } : treeChoice, isOn, act);
  }
  const all = allSamples(t);
  const made = all.filter(({ treeChoice }) => treeChoice.id);
  const ready = all.filter(({ treeChoice }) => !treeChoice.id);
  // One that came with a link is there as long as it is looked at.
  const isFromLink = now.tree === 'own' && !now.id;
  const more = el('button', { type: 'button', className: 'new', onclick: makeNew }, icon('plus'));
  more.append(el('b', {}, t('tree.new')));
  return el(
    'div',
    { className: 'shapes', role: 'group' },
    realLayout && realOne(),
    isFromLink ? cardFor('own', now.name || t('tree.from_link'), now, true, () => {}) : null,
    ...made.map(({ key, name, treeChoice }) =>
      cardFor(key, name, treeChoice, now.id === key, () => choose(treeChoice)),
    ),
    more,
    ...ready.map(readyOne),
  );
}
