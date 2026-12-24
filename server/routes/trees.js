/* Several trees in one home, and how each of them looks. */
import { copyOf, tidyTreeChoice } from '../../shared/tree-choice.js';
import { FIRST_TREE } from '../home.js';
import { need } from '../http.js';

export async function trees(app, { home, state, saved }) {
  app.post('/look', async ({ body, tree }) => {
    need(tree.setLook(body), 400, 'look');
    return state(tree);
  });
  app.post('/tree', async ({ body: { id, name, sample }, tree }) => {
    if (id === undefined) {
      need(home.hasRoom(), 409, 'too many trees');
      const added = home.add(name ?? '', sample === undefined ? null : copyOf(tidyTreeChoice(sample)));
      need(added, 500, 'failed');
      return saved(tree, added.id);
    }
    need(home.listed().some(one => one.id === id), 400, 'unknown tree');
    // The sample first: if it is refused, the name stays as it was, too.
    if (sample !== undefined) {
      const empty = home.treeOf(id);
      need(empty && !empty.strings().length && !empty.isMeasured(), 409, 'it has strings, or was measured');
      await empty.become(copyOf(tidyTreeChoice(sample)));
    }
    if (name !== undefined) home.rename(id, name);
    return saved(tree, id);
  });
  app.post('/tree/remove', async ({ body: { id } }) => {
    const tree = id === FIRST_TREE ? null : home.treeOf(id);
    need(tree, 400, 'unknown tree');
    await home.remove(tree);
    return state(home.treeOf(FIRST_TREE));
  });
}
