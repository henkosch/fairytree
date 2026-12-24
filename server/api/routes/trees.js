/* Several trees in one home, and how each of them looks. */
import { copyOf, tidyTreeChoice } from '../../../shared/tree-choice.js';
import { FIRST_TREE } from '../../trees/home.js';
import { need } from '../../lib/http.js';
import { applyGivenNow } from '../../../shared/given.js';

/** What a tree gets that is to be like a sample. */
const madeOf = sample => copyOf(tidyTreeChoice(sample));

export async function trees(app, { home, state, saved }) {
  function add({ name = '', sample }) {
    need(home.hasRoom(), 409, 'too many trees');
    const added = home.add(name, sample ? madeOf(sample) : null);
    need(added, 500, 'failed');
    return added.id;
  }
  async function change(body) {
    const { id } = body;
    need(home.listed().some(one => one.id === id), 400, 'unknown tree');
    let isPlayed = null;
    try {
      // All of it before anything is waited for: then the home may be another one (trees/reloadable-home.js).
      applyGivenNow(body, {
        // The sample first: if it is refused, the name stays as it was, too.
        sample(choice) {
          const empty = home.treeOf(id);
          need(empty && !empty.strings().length && !empty.isMeasured(), 409, 'it has strings, or was measured');
          isPlayed = empty.become(madeOf(choice));
        },
        name: name => home.rename(id, name),
      });
    } finally {
      await isPlayed;
    }
    return id;
  }

  app.post('/look', async ({ body, tree }) => {
    need(tree.setLook(body), 400, 'look');
    return state(tree);
  });
  app.post('/tree', async ({ body, tree }) => saved(tree, body.id ? await change(body) : add(body)));
  app.post('/tree/remove', async ({ body: { id } }) => {
    const tree = id === FIRST_TREE ? null : home.treeOf(id);
    need(tree, 400, 'unknown tree');
    await home.remove(tree);
    return state(home.treeOf(FIRST_TREE));
  });
}
