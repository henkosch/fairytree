/* Which tree the 3D picture shows. By itself the page shows the tree it is about:
 * the owner's, or the living-room tree. Somebody may choose a sample tree to look
 * at: a ready one (shared/trees/ready.js), or one of their own (samples.js). That is
 * only a picture: it is kept in this browser and may go along in a link, and no
 * server hears of it. A real tree can be made of a sample; it gets a copy.
 *
 *   { tree, id, name, own, fir, baubles, table }
 *   tree     an id of READY, 'own' for one made of `own`, or null: the page's own tree
 *   id       of one's own sample; without it an 'own' tree came with a link
 *   fir      one of KINDS, or null: what suits the tree. The same with `table`: true, false or null
 *
 * How the owner's real tree looks is said by the server (shared/trees/look.js).
 * This file runs in the browser and in Node.
 */
import { cleanName } from '../effects/recipes/recipe.js';
import { KINDS, TABLE, USUAL_WIDTH, tidyLook, widened } from './trees/look.js';
import { READY, asOwn, fromWord, readyTree, tidyOwn, toWord } from './trees/ready.js';

export { KINDS };
const isKind = kind => KINDS.includes(kind);
const LONGEST = 60;

/** A choice with only what makes sense, whoever sent it. */
export function tidyTreeChoice(given) {
  const { tree = null, id, name, own, fir, baubles, table } = given ?? {};
  const made = tree === 'own';
  return {
    tree: readyTree(tree) ? tree : null,
    id: made && typeof id === 'string' ? id : null,
    name: made ? cleanName(name).slice(0, LONGEST) : '',
    own: own ? tidyOwn(own) : null,
    fir: isKind(fir) ? fir : null,
    baubles: baubles !== false,
    table: typeof table === 'boolean' ? table : null,
  };
}
/** What to put up: { layout, looks }, `layout` null for the page's own tree, which looks as
 * `look` says if there is one; `looks` is for view.setLayout. */
export function pictureOf({ tree, own, fir, baubles, table }, look = null) {
  const standing = (on, high) => (on && high <= TABLE.most ? TABLE.base : 0);
  if (tree === null && look)
    return {
      layout: null,
      looks: {
        kind: look.fir ?? 'nordmann',
        baubles: look.baubles ?? true,
        base: standing(look.table, look.height),
        ...(look.height && { high: look.height }),
      },
    };
  const { layout = null, high, base = 0, fir: suits = 'nordmann' } = readyTree(tree, own) ?? {};
  return {
    layout,
    looks: { kind: fir ?? suits, baubles, base: standing(table ?? base > 0, high), ...(high && { high }) },
  };
}
/** The settings that a sample is made of; null if it is a map that somebody measured. */
function settingsOf({ tree, own }) {
  if (tree === 'own') return tidyOwn(own);
  return READY[tree]?.settings ? asOwn(tree) : null;
}
/** What a real tree gets when it is made of a sample, or takes over its look: { look, layout }. `layout`
 * says how it is wound, as far as the sample knows, and has its LEDs until there are real ones. */
export function copyOf(treeChoice) {
  const { layout, looks } = pictureOf(treeChoice);
  const own = settingsOf(treeChoice);
  const look = tidyLook({
    fir: looks.kind,
    baubles: looks.baubles,
    table: looks.base > 0,
    height: own?.height ?? looks.high,
    width: own?.width,
  });
  if (!layout) return { look, layout: null };
  const { turns, from, clockwise, stacked, regular, seed } = own ?? {};
  // The width is the look's business (widened): here everything is as wide as usual.
  return {
    look,
    layout: {
      ...widened({ ...layout, guessed: true }, own ? USUAL_WIDTH ** 2 / own.width : undefined),
      ...(own && { wound: { turns, from, clockwise, stacked, ...(regular && { regular }), seed } }),
    },
  };
}
/** What a link says about the picture, to be put after the show: '&tree=slim&fir=none', or nothing. */
export function treeChoiceLink({ tree, name, own, fir, baubles, table = null }) {
  const said = {
    ...(tree && { tree: toWord(tree, own) }),
    ...(tree === 'own' && name && { called: encodeURIComponent(name) }),
    ...(fir && { fir }),
    ...(!baubles && { baubles: 0 }),
    ...(table !== null && { table: Number(table) }),
  };
  return Object.entries(said)
    .map(([key, v]) => `&${key}=${v}`)
    .join('');
}
/** Reads it back, only what is there and means something; null if nothing is. */
export function treeChoiceIn(hash) {
  const said = new URLSearchParams(hash.replace(/^#/, ''));
  const found = fromWord(said.get('tree'));
  const fir = said.get('fir');
  const name = found?.own ? cleanName(said.get('called')).slice(0, LONGEST) : '';
  const changes = {
    ...found,
    ...(name && { name }),
    ...(isKind(fir) && { fir }),
    ...(said.get('baubles') === '0' && { baubles: false }),
    ...(['0', '1'].includes(said.get('table')) && { table: said.get('table') === '1' }),
  };
  return Object.keys(changes).length ? { tree: null, fir: null, baubles: true, ...changes } : null;
}
