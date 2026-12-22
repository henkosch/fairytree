/* Which tree the 3D picture shows. By itself the page shows the tree it is about:
 * the owner's, or the living-room tree. Somebody may choose another one to look
 * at (web/trees/ready.js), and which kind of fir it is. That is only a picture:
 * it is kept in this browser and may go along in a link, and no server hears of it.
 *
 *   { tree, own, fir, baubles }
 *   tree     an id of READY, 'own' for one made here from `own`, or null: the page's own tree
 *   fir      one of KINDS, or null: what suits the tree
 */
import { fromWord, readyTree, tidyOwn, toWord } from '../trees/ready.js';

export const KINDS = ['nordmann', 'slim', 'spruce', 'none'];
const isKind = kind => KINDS.includes(kind);

/** A choice with only what makes sense, whoever sent it. */
export function tidyScreen(given) {
  const { tree = null, own, fir, baubles } = given ?? {};
  return { tree: readyTree(tree) ? tree : null, own: own ? tidyOwn(own) : null, fir: isKind(fir) ? fir : null, baubles: baubles !== false };
}
/** What to put up: { layout, looks }, `layout` null for the page's own tree; `looks` is for view.setLayout. */
export function pictureOf({ tree, own, fir, baubles }) {
  const { layout = null, high, base = 0, fir: suits = 'nordmann' } = readyTree(tree, own) ?? {};
  return { layout, looks: { kind: fir ?? suits, baubles, base, ...(high && { high }) } };
}
/** What a link says about the picture, to be put after the show: '&tree=slim&fir=none', or nothing. */
export function screenLink({ tree, own, fir, baubles }) {
  const said = { ...(tree && { tree: toWord(tree, own) }), ...(fir && { fir }), ...(!baubles && { baubles: 0 }) };
  return Object.entries(said).map(([key, v]) => `&${key}=${v}`).join('');
}
/** Reads it back, only what is there and means something; null if nothing is. */
export function screenIn(hash) {
  const said = new URLSearchParams(hash.replace(/^#/, '')), found = fromWord(said.get('tree')), fir = said.get('fir'), changes = { ...found, ...(isKind(fir) && { fir }), ...(said.get('baubles') === '0' && { baubles: false }) };
  return Object.keys(changes).length ? { tree: null, fir: null, baubles: true, ...changes } : null;
}
