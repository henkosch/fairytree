/* Which trees there are: trees.json, [{ id, name }].
 *
 * A home with one tree has all its files in the data folder, and no trees.json.
 * Further trees have a folder each, trees/2, trees/3 ..., with the files that
 * are about one tree. What all of them share stays where it is.
 */
import fs from 'node:fs';
import { cleanName } from '../../effects/engine/catalogue/book.js';

/** The first tree is always there. Its files lie in the data folder itself, so it cannot be removed. */
export const FIRST_TREE = '1';
export const MOST_TREES = 10;
export const isTreeId = id => /^[1-9]\d{0,3}$/.test(id);

export function openTreeList(store) {
  let list = tidy(store.read('trees'));
  function save(next) {
    store.write('trees', next);
    list = next;
  }
  const folderOf = id => 'trees/' + id;
  /** The ids of the trees that have a folder. */
  function withFolder() {
    try {
      return fs.readdirSync(store.pathOf('trees')).filter(isTreeId);
    } catch (e) {
      return [];                         // there is only one
    }
  }
  return {
    all: () => list,
    /** Those that are not in use any more: their folders stay. */
    removed: () => withFolder().filter(id => !list.some(tree => tree.id === id)),
    has: id => list.some(tree => tree.id === id),
    /** The files of a tree. */
    storeOf: id => (id === FIRST_TREE ? store : store.inside(folderOf(id))),
    pathOf: id => store.pathOf(folderOf(id)),
    /** An id and a folder for a tree more. It is in the list only after add(). */
    makeFolder() {
      // The folder of one that was removed is kept, so its number is not used again.
      let number = 2;
      while (list.some(tree => tree.id === String(number)) || fs.existsSync(store.pathOf(folderOf(number)))) number++;
      store.folder(folderOf(number));
      return String(number);
    },
    add: (id, name) => save([...list, { id, name: cleanName(name) }]),
    rename: (id, name) => save(list.map(tree => (tree.id === id ? { ...tree, name: cleanName(name) } : tree))),
    remove: id => save(list.filter(tree => tree.id !== id)),
  };
}
/** In order, each once, the first tree at the top, whatever somebody wrote into the file. */
function tidy(kept) {
  const trees = new Map([[FIRST_TREE, { id: FIRST_TREE }]]);
  // Backwards, so that of two with the same id the first one stays.
  for (const tree of [...kept].reverse()) {
    const id = String(tree.id);
    if (isTreeId(id)) trees.set(id, { ...tree, id });
  }
  return [...trees.values()].sort((a, b) => a.id - b.id);
}
