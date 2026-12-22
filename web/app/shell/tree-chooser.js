/* The names of the home's trees to choose from, in place of the program's name;
 * nothing with one tree.
 */
import { byId, el } from '../dom.js';
import { t } from '../i18n.js';
import { treeName } from '../names.js';

const ALL = 'all';

/** `lookAt(id, all)` goes over to a tree. */
export function openTreeChooser({ realTree, side, lookAt }) {
  const select = byId('trees');
  function drawNames(trees, usable) {
    const names = [...usable.map(({ id }) => [id, treeName(trees, id)]), [ALL, t('ui.all_trees')]];
    if (select.dataset.names === JSON.stringify(names)) return;
    select.dataset.names = JSON.stringify(names);
    select.replaceChildren(...names.map(([value, textContent]) => el('option', { value, textContent })));
  }
  /** The tree that the page is on its way to counts at once. */
  function chosen(trees) {
    const { going, all, state } = realTree;
    if (going ? going.all : all) return ALL;
    return going ? going.tree ?? trees[0].id : state.tree;
  }
  select.onchange = () => {
    const isAll = select.value === ALL;
    lookAt(isAll ? realTree.state.tree : select.value, isAll);
  };
  return {
    draw() {
      const { state } = realTree, { trees = [] } = state ?? {}, usable = trees.filter(one => !one.failed);
      document.body.classList.toggle('several', usable.length > 1);
      select.hidden = usable.length < 2;
      // What is about the tree before takes no more taps.
      const isAboutTree = !!side.tool?.module.oneTree;
      byId('toolBox').inert = !!realTree.going && isAboutTree;
      if (!trees.length) return;
      drawNames(trees, usable);
      select.value = chosen(trees);
      if (isAboutTree) byId('toolTree').textContent = treeName(trees, state.tree);
    },
  };
}
