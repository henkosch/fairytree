/* The names of the home's trees to choose from, in place of the program's name;
 * nothing with one tree. And going over to another one.
 */
import { byId, el } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { treeName } from '../ui/names.js';

const ALL = 'all';

/** `parts` are those of page-shell.js; `follow(state)` hears the news of a connection, `redraw()` draws the
 * page anew. */
export function openTreeChooser(parts) {
  const { realTree, picture, current, navigation, side, sheet, navigationBar, filming, errorLine } = parts;
  const { follow, redraw } = parts;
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
    return going ? (going.tree ?? trees[0].id) : state.tree;
  }
  /** Looks at the tree with that id. The picture, the cards and an open tool go over to it. */
  async function lookAt(id, all) {
    const { state } = realTree;
    const isFirst = id === state?.trees?.[0].id;
    if (id !== state?.tree && sheet.shown?.id === 'tune') navigation.sheet(null);
    current.choosing(); // what is still being measured was chosen for the tree before
    const onItsWay = realTree.goTo(isFirst ? null : id, all);
    redraw();
    let arrived;
    try {
      arrived = await onItsWay;
    } catch (e) {
      errorLine.say('ui.server_gone');
      redraw();
      return;
    }
    if (!arrived) return;
    filming.abort();
    const isAboutTree = side.tool?.module.oneTree;
    const hadFocus = document.activeElement === select;
    picture.goOver(arrived);
    side.close();
    picture.comeHome();
    arrived.connection.watch(follow);
    navigationBar.draw();
    // A tool that is not about the tree goes on where it was.
    if (!realTree.going) await navigation.again({ again: !isAboutTree });
    if (hadFocus) select.focus({ preventScroll: true });
  }
  select.onchange = () => {
    const isAll = select.value === ALL;
    lookAt(isAll ? realTree.state.tree : select.value, isAll);
  };
  return {
    lookAt,
    /** The name of the tree that is controlled, or "All trees"; '' if the home has only one. */
    name() {
      const { trees = [] } = realTree.state ?? {};
      if (trees.filter(one => !one.failed).length < 2) return '';
      const id = chosen(trees);
      return id === ALL ? t('ui.all_trees') : treeName(trees, id);
    },
    draw() {
      const { state } = realTree;
      const { trees = [] } = state ?? {};
      const usable = trees.filter(one => !one.failed);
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
